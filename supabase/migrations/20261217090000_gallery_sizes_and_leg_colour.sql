BEGIN;

-- Gallery photo sizes and the leg (frame) colour on orders.

-- Each gallery photo can be tagged with a table size (Admin -> Gallery), used by the size filter.
ALTER TABLE public.gallery_items ADD COLUMN IF NOT EXISTS size text;
ALTER TABLE public.gallery_items DROP CONSTRAINT IF EXISTS gallery_items_size_check;
ALTER TABLE public.gallery_items ADD CONSTRAINT gallery_items_size_check
  CHECK (size IS NULL OR char_length(size) BETWEEN 1 AND 40);

-- Orders keep each item's leg colour next to its top colour.
-- Same function as 20261214120000, with the legs field added to each item.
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
      'color', NULLIF(left(btrim(COALESCE(it->>'color', '')), 50), ''),
      -- Leg colour: only the frame colours we make.
      'legs', CASE WHEN it->>'legs' IN ('Black', 'White') THEN it->>'legs' END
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

COMMIT;

NOTIFY pgrst, 'reload schema';
