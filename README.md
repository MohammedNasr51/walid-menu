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
- Anonymous menu usage events and digital-versus-paper feedback with optional private contact details for follow-up, explicit opt-in for publicly displayed comments, and dashboard summaries + charts.
- Dashboard-managed offers with schedule, HD Cloudflare R2 image upload, contents and discount. Active offers appear in a moving public banner and add their full bundle to the cart. The API validates and prices the offer again at checkout.
- Direct HD image uploads (up to 8 MB, magic-byte validated) stored in Cloudflare R2 across products, offers, and branding logo, with only public image URLs saved in MongoDB.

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
- `npm run test:e2e` — build the dashboard and run Edge/WebKit browser smoke tests against local mock API responses

Before the first browser run, install Playwright WebKit with `npx playwright install webkit`. The `edge` project uses a locally installed Microsoft Edge browser.
- `npm run build` — create all production builds

Set the real WhatsApp ordering number from the owner account before testing checkout. Customers provide their name and delivery details in the WhatsApp conversation.

## Architecture and safety

Dashboard requests never accept a trusted tenant ID from the browser. Authentication middleware resolves the user and every tenant-owned query includes that user's server-resolved `tenantId`. Public requests resolve the tenant by slug. Models include tenant-first compound indexes. Authentication uses a signed HTTP-only, SameSite cookie; production cookies are Secure. Login is rate limited and the API uses Helmet, restricted CORS, Zod validation, bcrypt, centralized errors, audit logs, and soft deletion.

Images uploaded from the dashboard (Products, Offers, Branding Logo) are validated by MIME type and binary magic bytes (up to 8 MB) and stored in **Cloudflare R2**, while MongoDB stores only the public image URLs. See `api-server/.env.example` for the `CF_*` environment variables.

Production dashboard API requests use same-origin `/api` through the dashboard Vercel rewrite, keeping session cookies first party. The public menu continues to call the API using `VITE_API_URL`.

## Production notes

Set a strong `JWT_SECRET`, configure exact production `CLIENT_ORIGINS` (HTTPS, no trailing slashes), configure Cloudflare R2 (`CF_ACCOUNT_ID`, `CF_R2_BUCKET`, `CF_R2_PUBLIC_URL`, `CF_R2_API_TOKEN`), use MongoDB Atlas with backups, serve all apps over HTTPS, and replace demo data before deployment. Google Fonts are loaded remotely; self-host them when offline guarantees are required.

- For the prepared Vercel + Deno Deploy flow, required environment variables, MongoDB Atlas setup, and the demo safety checklist, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).
- For the complete up-to-date architecture, live deployment details, Cloudflare R2 setup, and agent continuation handoff, see [`docs/antigravity-final-handoff.md`](./docs/antigravity-final-handoff.md).
- For the latest read-only production checks and remaining cafe acceptance work, see [`docs/launch-acceptance-2026-12-08.md`](./docs/launch-acceptance-2026-12-08.md).
