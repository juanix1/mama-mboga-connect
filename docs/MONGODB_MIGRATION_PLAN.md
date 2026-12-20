# Mama Mboga Connect — MongoDB Atlas migration

## Target architecture

- React + Vite remains the customer/seller web application.
- Express + Node.js is the application API.
- MongoDB Atlas stores users, seller applications, shops, products, orders and order items, rider locations and business ledger entries.
- Product images will use dedicated object storage; MongoDB stores URLs and metadata only.
- Vercel hosts the frontend. The API is intended for a separate Node host such as Render.

## Migration decisions

- Database: MongoDB Atlas.
- Migration type: clean start; no existing Supabase records are being imported.
- Work is isolated on `migration/mongodb-express`; production `main` remains unchanged.
- Draft pull request: [#1 — Replace Supabase with MongoDB Atlas](https://github.com/juanix1/mama-mboga-connect/pull/1).

## Implemented on the migration branch

- Express API package, MongoDB connection and Mongoose models.
- JWT authentication, bcrypt password hashing, public customer-only registration and rate-limited login/registration.
- CLI-only admin bootstrap; no public admin registration.
- Server-side role checks, seller applications, admin approval and shop verification endpoints.
- Public catalogue, seller-owned product and stock endpoints, seller ledger endpoints.
- Server-calculated checkout with one-shop enforcement, KSh 60 delivery fee, stock checks and MongoDB transaction.
- Customer order history and seller order inbox/status endpoints.
- Rider location data model and authorization-checked location endpoints (no rider assignment UI yet).
- React frontend switched from Supabase calls to the Express API.
- Supabase SDK, SQL schema, old Supabase helper, sample data fallback and demo map component removed from the app branch.
- Atlas setup and deployment instructions added.
- Backend model tests and GitHub Actions CI workflow added.

## Remaining before production

1. Run the GitHub Actions frontend build and backend test suite; fix any failures.
2. Add an administrator interface for reviewing seller applications and verifying shops.
3. Add secure product-image uploads through Cloudinary or another object-storage provider.
4. Add authenticated polling or Socket.IO for order status updates.
5. Complete rider onboarding, assignment, status transitions and the rider location-sharing UI.
6. Add end-to-end tests for registration, role escalation prevention, seller ownership, checkout, inventory concurrency and order visibility.
7. Create the Atlas cluster and restricted database user; configure backend secrets.
8. Deploy the API and Vercel frontend, then test against a non-production Atlas database before production cutover.
9. Decide separately whether to implement M-Pesa payments.

## Security and operational constraints

- MongoDB credentials and JWT secrets must remain backend-only; never put them in `VITE_*` variables.
- Public registration always creates a customer.
- Seller role assignment and shop verification are admin-only.
- Checkout derives prices from database records and decrements stock inside a transaction. Atlas supports the replica-set transactions required here.
- Do not show sample inventory when the API is unavailable.
- Do not display simulated GPS as live tracking.
- The migration branch is not deployed, merged or production-ready yet.
