# Mama Mboga Connect 🇰🇪

A neighbourhood produce marketplace and small-business toolkit, starting with a Githurai 45 pilot.

## Current architecture

- React + Vite frontend (Vercel)
- Express + Node.js API (deploy separately, e.g. Render)
- MongoDB Atlas database (Mongoose)
- JWT authentication with customer, seller, rider and admin roles
- Seller applications and administrator approval
- Verified shops and seller-managed product inventory
- Public catalogue, cart and checkout
- Transactional stock decrement and order creation
- Customer order history, seller order inbox and status updates
- Seller sales and expense ledger
- Admin dashboard for marketplace metrics, seller approval, shop verification, user/rider access, product moderation and order oversight
- Rider workspace for assigned deliveries, pickup/drop-off status and opt-in GPS location sharing

Supabase has been removed from the application path. No legacy Supabase customer, seller, product or order data is being migrated; this is a clean new database.

## Local development

Requirements: Node.js 20+ and a MongoDB Atlas cluster.

### 1. Configure MongoDB Atlas

1. Create a MongoDB Atlas project and a database cluster.
2. Create a database user with a strong password.
3. Add your development IP address to Network Access. Avoid opening database access to everyone unless you understand the risk.
4. Copy the Node.js driver connection string. Use the database name `mama_mboga_connect`.
5. Keep the full connection string private. Never put it in a `VITE_*` variable or commit it.

Atlas clusters support the replica-set transactions used by checkout. A standalone local MongoDB server will not support this transaction workflow without replica-set configuration.

### 2. Start the API

```bash
cd backend
npm install
Copy-Item .env.example .env
```

Set these values in `backend/.env`:

- `MONGODB_URI`: your Atlas connection string
- `JWT_SECRET`: a random secret of at least 32 characters
- `CLIENT_ORIGIN`: the frontend origin, e.g. `http://localhost:5173`
- `PORT`: optional; defaults to 5000

Start the API:

```bash
npm run dev
```

Health check: `http://localhost:5000/api/health`.

### 3. Start the frontend

In a second terminal, from the repository root:

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend reads `VITE_API_URL`. Locally it defaults to `http://localhost:5000/api`.

### 4. Create the first administrator

The public registration endpoint always creates a customer account. It never accepts a role from the browser.

Create the first admin from the backend folder using a one-time CLI operation. Set `ADMIN_EMAIL`, `ADMIN_FULL_NAME`, and `ADMIN_PASSWORD` (at least 12 characters) in the backend environment, then run:

```bash
npm run bootstrap-admin
```

Remove the temporary admin password from the environment after the bootstrap. Never create a public admin-registration endpoint.

## Seller workflow

1. A customer creates an account and submits a seller application.
2. An administrator reviews the application using the protected `/api/admin/seller-applications` endpoints.
3. Approval grants the seller role.
4. The seller creates a shop; new shops are private until an administrator verifies them.
5. Verified sellers list produce and maintain stock.
6. Customers can order only available products from one verified, open shop per order.

## Checkout and order status

The API calculates prices from database records and applies the KSh 60 delivery fee. It uses a MongoDB transaction to decrement stock and create the order atomically. Stock is checked again during checkout to prevent overselling.

Checkout currently records an order only. M-Pesa collection is not enabled. Sellers move orders through accepted, preparing and ready-for-pickup. Admins assign rider accounts; riders confirm pickup, start delivery, share their current GPS location on demand and mark deliveries complete. Customer-facing continuous live map tracking and automatic GPS streaming are not enabled yet.

## End-to-end test sequence\n\n1. Bootstrap the first administrator with the one-time CLI script. Do not expose admin registration publicly.\n2. Register a customer account and confirm sign-in, marketplace browsing and order history.\n3. Register a second account and submit a seller application.\n4. Sign in as admin, approve the application, then sign in as the seller and create a shop.\n5. Verify the shop in the admin dashboard; create products and add stock. Product photos can currently be supplied as an image URL.\n6. Sign in as customer, add products from that shop to the basket and place an order. Checkout uses a KSh 60 delivery fee and currently records the order without collecting payment.\n7. Sign in as seller and move the order to ready for pickup.\n8. In the admin dashboard, create rider access for a trusted customer account and assign that rider to the ready order.\n9. Sign in as rider, confirm pickup, start delivery, share GPS location and mark the order delivered.\n\nAutomated CI runs the frontend production build, backend syntax checks and backend model tests. A complete browser-based end-to-end test against the deployed Atlas database is still required before production release.\n\n## Deployment

### Backend

Deploy the `backend` directory as a Node web service. Set:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLIENT_ORIGIN` to the exact deployed Vercel origin
- `NODE_ENV=production`

Build command: `npm install`

Start command: `npm start`

### Frontend

Deploy the repository's frontend from the root on Vercel. Set `VITE_API_URL` to the deployed backend URL plus `/api`, for example `https://your-api.example.com/api`.

Do not deploy or merge this migration branch to production until the CI build and an end-to-end test against a non-production Atlas database have passed.

## Security notes

- Passwords are hashed with bcrypt.
- JWT secrets and MongoDB credentials are backend-only.
- Public registration always assigns the customer role.
- Seller approval and shop verification are admin-only.
- Seller product and ledger operations are scoped to the authenticated seller's shop.
- Checkout uses server-side prices, inventory checks and a database transaction.
- No live rider location is shown unless an authenticated rider is assigned to an active order and sends a location update.


## Multilingual experience and order chat

The multilingual feature branch adds English (`en`), Kiswahili (`sw`) and Arabic (`ar`) preferences, with Arabic right-to-left document direction. Signed-in users can save their language from the language selector.

Order chat is restricted to the order's customer, assigned rider, shop owner and administrators. Messages retain their original text and store translations for the other participants' saved language preferences. The chat panel refreshes messages periodically. Browser speech recognition can dictate a message in the selected language where the browser supports it; this is speech-to-text dictation, not an uploaded audio voice note.

To enable automatic message translation, configure a trusted LibreTranslate-compatible service in the backend environment:

- `LIBRETRANSLATE_URL`: base URL of the translation service
- `LIBRETRANSLATE_API_KEY`: optional provider key, if required

Chat messages are sent to that translation provider for translation. If the translation service is not configured or unavailable, the original message remains available and the chat indicates that translation is unavailable. Do not use an untrusted public translation endpoint for sensitive conversations.

The current feature branch adds the language selector and chat controls; full translation of every marketplace, seller, rider and admin screen, production translation-provider configuration, and end-to-end tests remain required before declaring the multilingual release complete.
