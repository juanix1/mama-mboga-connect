# Mama Mboga Connect 🇰🇪

A neighbourhood produce marketplace and small-business toolkit, starting with a Githurai 45 pilot.

## MVP features
- Customer marketplace with sample produce and shop cards
- Seller dashboard with stock, sales, expenses and estimated profit
- Order status and delivery tracking map (demo rider marker)
- Leaflet + OpenStreetMap map tiles (no map API key required)
- Supabase client setup and starter SQL schema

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

## Supabase setup
1. Create a Supabase project.
2. Copy the project URL and anon/public key into `.env`.
3. Run `supabase/schema.sql` in the Supabase SQL Editor.
4. The UI currently runs in demo mode when Supabase credentials are absent. Authentication, live database writes, M-Pesa and production GPS updates are not yet enabled.

## Map and tracking notes
The map is centred on the Githurai 45 pilot area using an approximate map centre. The moving rider marker is a demo simulation, not a real rider location. Production tracking must only share a rider's location while they have an active assigned delivery and have granted device location permission.

## Deployment
Push this folder to a GitHub repository, then import that repository into Vercel. Vite defaults are detected automatically. Add the Supabase environment variables in Vercel after the Supabase project is created.
