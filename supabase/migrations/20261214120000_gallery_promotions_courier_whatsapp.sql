-- Customer gallery, promotions, the courier fee deposit and WhatsApp order alerts.
-- Safe to run more than once.
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Customer gallery: photos of tables delivered to customers.
--    Images go to the public "product-images" bucket, folder gallery/.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '' CHECK (char_length(caption) <= 200),
  location TEXT CHECK (char_length(location) <= 80),
  category TEXT NOT NULL DEFAULT 'office'
    CHECK (category IN ('office', 'home', 'institute', 'shop', 'other')),
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Published gallery items are public" ON public.gallery_items;
CREATE POLICY "Published gallery items are public" ON public.gallery_items
FOR SELECT USING (published OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins manage gallery items" ON public.gallery_items;
CREATE POLICY "Admins manage gallery items" ON public.gallery_items
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS gallery_items_updated_at ON public.gallery_items;
CREATE TRIGGER gallery_items_updated_at
BEFORE UPDATE ON public.gallery_items
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT ON public.gallery_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.gallery_items TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Settings edited in the admin panel, stored in site_content (public read).
--    "delivery": fees and the bank account for courier fee deposits.
--    "promo":    the discount banner and popup.
-- ---------------------------------------------------------------------------
INSERT INTO public.site_content (key, value) VALUES
  ('delivery', jsonb_build_object(
    'western_fee', 0,
    'courier_fee', 0,
    'bank_name', '',
    'account_name', '',
    'account_number', '',
    'branch', ''
  )),
  ('promo', jsonb_build_object(
    'enabled', false,
    'placement', 'banner',
    'headline', '',
    'message', '',
    'code', '',
    'cta_label', 'Shop tables',
    'cta_link', '/shop',
    'image_url', '',
    'starts_at', '',
    'ends_at', ''
  ))
ON CONFLICT (key) DO NOTHING;

-- The delivery charge for a district, from the admin settings. Western Province
-- (Colombo, Gampaha, Kalutara) pays western_fee; every other district pays the
-- courier fee. Used by the order trigger and by the payhere-checkout function.
CREATE OR REPLACE FUNCTION public.delivery_fee_for(_district text)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT CASE WHEN fee ~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' THEN fee::numeric END
    FROM (
      SELECT CASE WHEN _district IN ('Colombo', 'Gampaha', 'Kalutara')
                  THEN value->>'western_fee' ELSE value->>'courier_fee' END AS fee
      FROM public.site_content
      WHERE key = 'delivery'
    ) s
  ), 0);
$$;

REVOKE ALL ON FUNCTION public.delivery_fee_for(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delivery_fee_for(text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Orders: courier fee deposit and the one-time WhatsApp alert.
-- ---------------------------------------------------------------------------
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS deposit_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS deposit_status text NOT NULL DEFAULT 'not_required';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS deposit_received_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS whatsapp_notified_at timestamptz;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_deposit_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_deposit_status_check
  CHECK (deposit_status IN ('not_required', 'awaiting', 'received'));

-- The order trigger now prices delivery from the admin settings and decides
-- whether a courier fee deposit is needed. Browsers cannot set either.
CREATE OR REPLACE FUNCTION public.enforce_order_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  it jsonb;
  p record;
  qty integer;
  new_items jsonb := '[]'::jsonb;
  sub numeric := 0;
BEGIN
  NEW.whatsapp_notified_at := NULL;
  NEW.deposit_received_at := NULL;

  IF NEW.payment_method = 'card' THEN
    -- Card orders pay delivery with the card; only the payhere-checkout function creates them.
    NEW.deposit_amount := 0;
    NEW.deposit_status := 'not_required';
    RETURN NEW;
  END IF;

  IF NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' THEN
    RAISE EXCEPTION 'Order items are missing' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(NEW.items) < 1 OR jsonb_array_length(NEW.items) > 20 THEN
    RAISE EXCEPTION 'An order needs between 1 and 20 items' USING ERRCODE = '22023';
  END IF;

  FOR it IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
    IF COALESCE(it->>'quantity', '') !~ '^[0-9]{1,3}$' THEN
      RAISE EXCEPTION 'Item quantity must be a whole number' USING ERRCODE = '22023';
    END IF;
    qty := (it->>'quantity')::integer;
    IF qty < 1 OR qty > 20 THEN
      RAISE EXCEPTION 'Item quantity must be between 1 and 20' USING ERRCODE = '22023';
    END IF;

    IF COALESCE(it->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'An item in this order is no longer available' USING ERRCODE = '22023';
    END IF;
    SELECT id, name, price INTO p FROM public.products WHERE id = (it->>'product_id')::uuid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'An item in this order is no longer available' USING ERRCODE = '22023';
    END IF;

    sub := sub + p.price * qty;
    new_items := new_items || jsonb_strip_nulls(jsonb_build_object(
      'product_id', p.id,
      'name', p.name,
      'price', p.price,
      'quantity', qty,
      'color', NULLIF(left(btrim(COALESCE(it->>'color', '')), 50), '')
    ));
  END LOOP;

  NEW.items := new_items;
  NEW.subtotal := sub;
  NEW.delivery_fee := public.delivery_fee_for(NEW.district);
  NEW.total := sub + NEW.delivery_fee;

  -- Outside the Western Province the courier fee is deposited before the order is confirmed.
  IF COALESCE(NEW.district, '') NOT IN ('Colombo', 'Gampaha', 'Kalutara') AND NEW.delivery_fee > 0 THEN
    NEW.deposit_amount := NEW.delivery_fee;
    NEW.deposit_status := 'awaiting';
  ELSE
    NEW.deposit_amount := 0;
    NEW.deposit_status := 'not_required';
  END IF;

  IF NEW.order_ref !~ '^TLK-[0-9]{6}-[A-Z0-9]{5}$' THEN
    RAISE EXCEPTION 'Invalid order reference' USING ERRCODE = '22023';
  END IF;
  IF char_length(btrim(COALESCE(NEW.customer_name, ''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Customer name is missing or too long' USING ERRCODE = '22023';
  END IF;
  IF char_length(COALESCE(NEW.customer_email, '')) > 320
     OR char_length(COALESCE(NEW.customer_phone, '')) > 50
     OR char_length(COALESCE(NEW.shipping_address, '')) > 1000
     OR char_length(COALESCE(NEW.city, '')) > 100
     OR char_length(COALESCE(NEW.district, '')) > 100
     OR char_length(COALESCE(NEW.notes, '')) > 2000 THEN
    RAISE EXCEPTION 'One of the order fields is too long' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_enforce_integrity ON public.orders;
CREATE TRIGGER orders_enforce_integrity
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.enforce_order_integrity();

-- The order status lookup (payment result page) also reports the deposit.
DROP FUNCTION IF EXISTS public.get_order_status(text);
CREATE FUNCTION public.get_order_status(_order_ref text)
RETURNS TABLE (
  order_ref text, status text, payment_status text, total numeric, payment_method text,
  deposit_amount numeric, deposit_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.order_ref, o.status, o.payment_status, o.total, o.payment_method,
         o.deposit_amount, o.deposit_status
  FROM public.orders o
  WHERE o.order_ref = _order_ref
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_order_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_status(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
