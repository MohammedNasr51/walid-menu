# Waleed Eltantawy Digital Menu

A production-minded, multi-tenant digital menu prototype with three separately deployable projects:

- `menu-web` — mobile-first public QR menu (React + TypeScript)
- `dashboard-web` — restaurant management dashboard (React + TypeScript)
- `api-server` — tenant-safe REST API (Express + MongoDB)

The repository includes polished bilingual demo content and generated product photography for marketing previews. Product details and prices should still be approved by the restaurant before a real customer launch.

## Current features

- Arabic and English public menu with search across all categories, product options, and piece or kilogram quantities. Kilogram quantities accept up to two decimal places.
- Local cart with preparation notes. Checkout saves an order before opening a prefilled WhatsApp conversation. A saved order or WhatsApp click is not a confirmed sale; staff confirm orders in the dashboard.
- Dashboard staff accounts with owner/editor permissions and an owner-only audit log.
- Anonymous menu usage events and digital-versus-paper feedback, with dashboard summaries. The feedback form does not request customer contact details.
- Dashboard-managed offers with schedule, image, contents and discount. Active offers appear in a moving public banner and add their full bundle to the cart. The API validates and prices the offer again at checkout.

## Requirements

- Node.js 22+
- npm 10+
- Docker Desktop (or a local MongoDB 8 instance)

## Quick start

```bash
docker compose up -d
npm install
npm run install:all
copy api-server\.env.example api-server\.env
copy menu-web\.env.example menu-web\.env
copy dashboard-web\.env.example dashboard-web\.env
npm run seed
npm run dev
```

Open:

- Public menu: http://localhost:5173/waleed-eltantawy
- Dashboard: http://localhost:5174
- API health: http://localhost:4000/api/health

Demo credentials: `owner@waleed-menu.demo` / `WaleedDemo123!`

## Root commands

- `npm run install:all` — install all three projects
- `npm run dev` — start API, menu and dashboard
- `npm run seed` — replace the local database with demo data
- `npm test` — run all test suites
- `npm run build` — create all production builds

Set the real WhatsApp ordering number from the owner account before testing checkout. Customers provide their name and delivery details in the WhatsApp conversation.

## Architecture and safety

Dashboard requests never accept a trusted tenant ID from the browser. Authentication middleware resolves the user and every tenant-owned query includes that user's server-resolved `tenantId`. Public requests resolve the tenant by slug. Models include tenant-first compound indexes. Authentication uses a signed HTTP-only, SameSite cookie; production cookies are Secure. Login is rate limited and the API uses Helmet, restricted CORS, Zod validation, bcrypt, centralized errors, audit logs, and soft deletion.

The prototype uses URL-based image abstraction and a local branded placeholder treatment. Real product photography can later be connected through Cloudinary or another image service without changing the menu data shape.

## Production notes

Set a strong `JWT_SECRET`, configure exact production `CLIENT_ORIGINS`, use MongoDB Atlas with backups, serve all apps over HTTPS, and replace demo data before deployment. Google Fonts are loaded remotely; self-host them when offline guarantees are required.

For the prepared Vercel + Deno Deploy flow, required environment variables, MongoDB Atlas setup, and the demo safety checklist, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).
