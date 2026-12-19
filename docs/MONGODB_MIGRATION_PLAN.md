# Mama Mboga Connect — MongoDB migration

## Target architecture

- React + Vite remains the customer/seller web application.
- Express + Node.js becomes the only application API.
- MongoDB Atlas stores users, seller applications, shops, products, orders, order items, rider locations and business ledger entries.
- Product images move to a dedicated object-storage provider; MongoDB stores only the resulting image URL and metadata.
- Vercel continues to host the frontend. The API can be deployed separately on Render.

## Migration principles

1. Work on `migration/mongodb-express`; do not change production `main` during the migration.
2. Never expose MongoDB credentials, JWT secrets or privileged API credentials in `VITE_*` variables.
3. Move all database access and privileged operations behind the Express API.
4. Enforce roles, seller approval, shop verification, stock checks and order totals on the server.
5. Keep checkout transactional where the MongoDB deployment supports transactions (Atlas replica set); use idempotency protection for order creation.
6. Do not silently show demo inventory when the API is unavailable.
7. Remove the Supabase SDK and all Supabase environment/configuration only after every feature has an API replacement and the frontend has been switched over.

## Feature mapping

| Existing capability | MongoDB implementation |
| --- | --- |
| Email/password auth | Users collection, bcrypt password hashes, signed JWT access tokens |
| Profiles and roles | User document; role changes restricted to admin-controlled API |
| Seller applications | SellerApplication collection; admin-only approve/reject endpoints |
| Shops and verification | Shop collection; verification is admin-only |
| Catalogue and inventory | Product collection with server-side availability filtering |
| Checkout | Order and OrderItem documents; server-calculated prices and stock validation |
| Seller order inbox | Authenticated seller-scoped order endpoints and status transition validation |
| Customer order history | Authenticated customer-scoped order endpoints |
| Realtime order status | First release: authenticated polling; later: Socket.IO or managed realtime |
| Business ledger | BusinessEntry collection scoped to verified shop ownership |
| Product photos | Object storage (Cloudinary or equivalent); API validates ownership and file limits |
| Rider GPS | RiderLocation collection with active-assignment authorization; not enabled until assignment flow exists |

## Current implementation started

- Added an isolated Express API package and startup entry point.
- Added MongoDB connection configuration, health endpoint, CORS/security headers, request-size limit, rate limiting and centralized error handling.
- Added a backend environment template and this migration plan.

## Remaining phases

1. Implement Mongoose models, indexes and validation.
2. Implement authentication, profile, seller application and admin approval APIs.
3. Implement shops, products, image upload integration and ledger APIs.
4. Implement secure order creation, stock reservation/decrement and seller status APIs.
5. Replace Supabase calls in the React app with an API client; remove demo fallback from production.
6. Add tests for authorization, seller approval, checkout, inventory concurrency and order visibility.
7. Configure Atlas, local environment variables, Render API deployment and Vercel frontend environment.
8. Export/import existing live data only if access to the current Supabase project and a verified export are provided. The repository alone does not contain production records.

## Cutover checklist

- [ ] MongoDB Atlas database and restricted database user created
- [ ] API secrets configured only in backend hosting environment
- [ ] Mongoose models and indexes deployed
- [ ] All API routes and authorization tests passing
- [ ] Frontend no longer imports or calls Supabase
- [ ] Product image storage migrated
- [ ] Existing data exported, transformed and imported (if required)
- [ ] Vercel and API production smoke tests passing
- [ ] Supabase credentials removed from frontend and old project retired only after validation
