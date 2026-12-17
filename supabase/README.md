# TableLK backend setup (Supabase project `hraxbaajigsfymqybqdc`)

The old Supabase project is gone. These steps set up the new, empty project once.

## 1. Create the database

1. Open https://supabase.com/dashboard/project/hraxbaajigsfymqybqdc → **SQL Editor** → **New query**.
2. Paste the whole of `supabase/setup.sql` and click **Run** (confirm the "destructive operation" warning; it only drops policies it recreates).
3. It runs in one transaction: tables, security rules, functions, the `product-images` storage bucket and the 6 starter products. Run it only once.

**Already ran `setup.sql` before the carousel/reviews update?** Run only
`supabase/migrations/20261115090000_hero_slides_customer_reviews.sql` the same way.
It adds the `hero_slides` and `customer_reviews` tables (Admin → Carousel / Reviews) and
seeds the carousel with the current product photos. It is safe to run more than once.

## 2. Create the admin account

1. Dashboard → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Email `kalanabimsara@tablelk.com`, a password of your choice, tick **Auto Confirm User**.
3. That email gets the admin role automatically. To make any *other* existing user an admin, run in the SQL Editor:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'someone@example.com'
on conflict do nothing;
```

## 3. Deploy the edge functions

Install the Supabase CLI (https://supabase.com/docs/guides/local-development/cli/getting-started, e.g. `npm i -g supabase` or `scoop install supabase`), then from the project folder:

```bash
supabase login
supabase link --project-ref hraxbaajigsfymqybqdc
supabase functions deploy admin-users --no-verify-jwt
supabase functions deploy payhere-checkout --no-verify-jwt
supabase functions deploy payhere-notify --no-verify-jwt
```

**No CLI? Use the dashboard instead.** For each function (`admin-users`, `payhere-checkout`, `payhere-notify`):

1. Dashboard → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Name it exactly as above, replace the sample code with the contents of
   `supabase/functions/<name>/index.ts`, and click **Deploy function**.
3. Open the function → **Details** → turn **off** "Verify JWT with legacy secret" (Enforce JWT) → **Save**.
   The site uses the new publishable key, which is not a JWT, so the check must be off;
   each function does its own authorisation.

Until `admin-users` is deployed, Admin → Users shows "the admin-users server function isn't deployed".

## 4. PayHere card payments

```bash
supabase secrets set PAYHERE_MERCHANT_ID=xxxxxxx PAYHERE_MERCHANT_SECRET=xxxxxxxx PAYHERE_SANDBOX=true SITE_URL=https://www.tablelk.com
```

- **Sandbox credentials:** sign up at https://sandbox.payhere.lk → **Settings → Domains & Credentials** → add the domain `www.tablelk.com`. The Merchant ID is shown there and the Merchant Secret is generated for that domain.
- **Going live:** after PayHere approves your live account, add `www.tablelk.com` under the live account's Domains & Credentials and run
  `supabase secrets set PAYHERE_MERCHANT_ID=<live id> PAYHERE_MERCHANT_SECRET=<live secret> PAYHERE_SANDBOX=false`.
- Until the secrets are set, card checkout answers "Card payments are not configured yet"; cash on delivery and WhatsApp orders keep working.
- PayHere reports payments to `https://hraxbaajigsfymqybqdc.supabase.co/functions/v1/payhere-notify`, which marks orders paid. Logs: Dashboard → Edge Functions → payhere-notify → Logs.

## 5. Auth URLs

Dashboard → **Authentication → URL Configuration**:

- Site URL: `https://www.tablelk.com`
- Redirect URLs: add `https://www.tablelk.com/reset-password`

## 6. Redeploy the website

The site's Supabase URL and key changed in the code (`src/integrations/supabase/client.ts`, `.env`). Redeploy the Netlify site after pulling these changes, otherwise the live site keeps talking to the old, deleted project.

## Security hardening (2026-11-15)

Run `supabase/migrations/20261115120000_security_hardening.sql` once in the SQL Editor of the live project
(`supabase/setup.sql` already includes it for a brand-new project). It:

- stops the sign-up trigger from granting the admin role by email address,
- removes the public `check_email_exists` function,
- rebuilds item names, prices and totals of cash-on-delivery / WhatsApp orders from the `products` table,
- limits the `product-images` bucket to image files up to 15 MB.

Admins are added from the dashboard's Users tab, or in the SQL Editor:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE email = '<address>'
ON CONFLICT DO NOTHING;
```

List the current admins:

```sql
SELECT u.email, u.created_at, u.last_sign_in_at
FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
WHERE r.role = 'admin';
```

## Customer gallery, offers, courier fee and WhatsApp alerts (2026-12-14)

### 1. Database

Run `supabase/migrations/20261214120000_gallery_promotions_courier_whatsapp.sql` once in the SQL Editor
of the live project (`supabase/setup.sql` already includes it for a brand-new project). It adds:

- the `gallery_items` table (Admin → Gallery, shown on `/gallery`),
- the `delivery` and `promo` settings (Admin → Delivery, Admin → Offers),
- courier fee pricing in the order trigger: outside the Western Province, cash-on-delivery and WhatsApp
  orders get `deposit_status = 'awaiting'` until an admin clicks **Mark deposit received** in Admin → Orders,
- `orders.whatsapp_notified_at`, so each order is announced on WhatsApp only once.

Then open **Admin → Delivery** and enter the courier fee and the bank account customers deposit it to.
Until a courier fee is saved, delivery stays free everywhere and no deposit is asked for.

### 2. Edge functions

Deploy the new function and redeploy the two PayHere functions (they now read the courier fee from the
database and announce paid card orders):

```bash
supabase functions deploy order-notify --no-verify-jwt
supabase functions deploy payhere-checkout --no-verify-jwt
supabase functions deploy payhere-notify --no-verify-jwt
```

### 3. WhatsApp order alerts

`order-notify` sends each new order to the number(s) in `WHATSAPP_ALERT_TO` (international format
without `+`, e.g. `94724613204`). Choose one of the two services; set `WHATSAPP_PROVIDER` to switch.

**CallMeBot (quick, free, unofficial).** From the phone that should receive the alerts, follow the
steps at https://www.callmebot.com/blog/free-api-whatsapp-messages/ (save their number, send them the
activation message) and you receive an API key. Then:

```bash
supabase secrets set WHATSAPP_PROVIDER=callmebot WHATSAPP_ALERT_TO=94724613204 CALLMEBOT_APIKEY=<key>
```

Alerts arrive from CallMeBot's number. The service has no guarantee, so treat it as a start.

**Meta WhatsApp Cloud API (official).**

1. In Meta Business Suite → WhatsApp Manager, add a sending number. It must be a number that is not
   already in use on the WhatsApp Business app, unless you use Meta's coexistence option.
2. Create a **Utility** message template named `new_order_alert`, language English, with this body:

   ```
   You have a new order on tablelk.com.
   Order: {{1}}
   Customer: {{2}}
   Items: {{3}}
   Total: {{4}}
   Payment: {{5}}
   Deliver to: {{6}}
   Notes: {{7}}
   ```

3. Create a System User with a permanent token that has `whatsapp_business_messaging`, and copy the
   sending number's **Phone number ID**.
4. Set the secrets:

```bash
supabase secrets set WHATSAPP_PROVIDER=meta WHATSAPP_ALERT_TO=94724613204 WHATSAPP_TOKEN=<token> WHATSAPP_PHONE_NUMBER_ID=<id>
```

Optional: `WHATSAPP_TEMPLATE`, `WHATSAPP_TEMPLATE_LANG`, `WHATSAPP_GRAPH_VERSION`.
Without any of these secrets the function answers `not_configured` and orders work as before.
Logs: Dashboard → Edge Functions → order-notify → Logs.

## Gallery sizes, leg colour and order tabs (2026-12-17)

1. Run `supabase/migrations/20261217090000_gallery_sizes_and_leg_colour.sql` in the SQL Editor. It adds a
   `size` column to `gallery_items` (Admin → Gallery size list, and the size filter on /gallery) and makes
   cash on delivery and WhatsApp orders keep each item's leg colour (`legs`: Black or White).
2. Redeploy `payhere-checkout` (card orders keep the leg colour) and `order-notify` (the alert shows it).

Until then the site still works: sizes can't be saved in Admin → Gallery, and new orders arrive without
the leg colour (Admin → Orders shows "not given, ask the customer").
