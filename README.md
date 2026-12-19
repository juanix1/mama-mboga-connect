# Mama Mboga Connect 🇰🇪

A neighbourhood produce marketplace and small-business toolkit, starting with a Githurai 45 pilot.

## Connected MVP
- Supabase email/password sign-up and sign-in
- Automatic customer profile creation
- Seller application and administrator approval workflow
- Seller shop creation after approval
- Seller product listing, price editing, stock management and secure product photo uploads (JPG/PNG/WebP, max 5 MB)\n- Seller sales and expense ledger with running balance
- Public catalogue limited to available products from verified, open shops
- Transactional checkout that creates an order and order items, validates stock, and decrements inventory
- Customer order history with realtime order-status updates
- Seller order inbox and status management
- Row-level security and database checks protecting seller roles, shop verification and order totals

## Not yet enabled
- M-Pesa payments: checkout records an order but does not charge a customer.
- Live rider GPS: order status is realtime, but GPS location sharing and rider assignment are not enabled.
- Product photo uploads: product images are not yet uploaded to Supabase Storage.
- Seller applications and shop verification require an administrator to review them.

## Run locally
```bash
npm install
cp .env.example .env
npm run dev
```

## Build
```bash
npm run build
```

## Supabase environment
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your local environment and Vercel project. Never put a Supabase service-role or secret key in a browser environment variable.

The live Supabase database has the schema, RLS policies, auth profile trigger, seller request table and secure checkout function applied.

## Seller approval (administrator)
1. Review pending applications:
   ```sql
   select * from public.seller_requests where status = 'pending' order by created_at;
   ```
2. After checking the seller, approve their account using the applicant's user UUID:
   ```sql
   update public.profiles set role = 'seller' where id = '<USER_UUID>';
   update public.seller_requests set status = 'approved' where user_id = '<USER_UUID>';
   ```
3. The seller signs in and creates their shop profile. Verify the shop only after confirming the business:
   ```sql
   update public.shops set is_verified = true where id = '<SHOP_UUID>';
   ```
4. To reject an application, update its status to `rejected`. Do not grant seller roles without verification.

These role and verification fields are protected from ordinary signed-in users. Perform approval changes only from the Supabase SQL Editor as an administrator.

## Product image storage\nProduct photos are stored in the public `product-images` bucket. Uploads are restricted by Storage RLS to the owner of the shop folder; public users can only read images. Supported formats are JPG, PNG and WebP, up to 5 MB.\n\n## Order and tracking notes
Checkout accepts products from one shop per order, adds the configured KSh 60 delivery fee, checks available stock and records the order atomically. The order is initially `pending`. Sellers can update order status from their workspace, and signed-in customers receive realtime status changes. No payment is collected.

The former animated map was only a demonstration. It is not presented as real GPS tracking. Live tracking must only share a rider's location while they have an assigned active delivery and have granted device location permission.

## Deployment
The production site is deployed on Vercel from the GitHub `main` branch.