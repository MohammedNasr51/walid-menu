# Demo deployment: Vercel + Deno Deploy

This repository is prepared as three projects from one monorepo:

- `menu-web`: public marketing menu on Vercel
- `dashboard-web`: management dashboard on Vercel
- `api-server`: Express API on the current Deno Deploy platform
- MongoDB Atlas: persistent demo database

## 1. Create the MongoDB Atlas database

1. Create an Atlas cluster and a database user with access only to the demo database.
2. Add the network access required by Deno Deploy. If a stable egress option is unavailable, Atlas may require `0.0.0.0/0`; use a strong generated database password and least-privilege user.
3. Copy the `mongodb+srv://...` connection string.

Do not use the local Docker MongoDB URL in production.

## 2. Deploy the API to Deno Deploy

Create a Dynamic application from this repository with:

- Root directory: `api-server`
- Install command: `deno install`
- Build command: leave empty
- Runtime: Dynamic, entrypoint `src/index.ts`

These values are also committed under the `deploy` section in `api-server/deno.json`, which takes precedence when Deno Deploy detects it.

Set these Production environment variables:

```text
NODE_ENV=production
MONGODB_URI=mongodb+srv://...
JWT_SECRET=<at-least-32-random-characters>
CLIENT_ORIGINS=https://YOUR-MENU.vercel.app,https://YOUR-DASHBOARD.vercel.app
PUBLIC_MENU_URL=https://YOUR-MENU.vercel.app/waleed-eltantawy
COOKIE_SAME_SITE=none
```

After the first deployment, run the seed once from a trusted machine:

```bash
cd api-server
MONGODB_URI="mongodb+srv://..." npm run seed
```

Do not run the seed during every deployment because it intentionally replaces demo data.

Verify `https://YOUR-APP.YOUR-ORG.deno.net/api/health` before deploying the frontends.

## 3. Deploy the public menu to Vercel

Import the same Git repository as a new Vercel project:

- Root Directory: `menu-web`
- Framework: Vite
- Build command/output are already defined in `vercel.json`

Set:

```text
VITE_API_URL=https://YOUR-APP.YOUR-ORG.deno.net/api
```

The SPA rewrite makes `/waleed-eltantawy` work on direct visits and refreshes.

## 4. Deploy the dashboard to Vercel

Import the repository as another Vercel project:

- Root Directory: `dashboard-web`
- Framework: Vite

Set:

```text
VITE_PUBLIC_MENU_URL=https://YOUR-MENU.vercel.app/waleed-eltantawy
```

The dashboard uses same-origin `/api` requests in production. Its `vercel.json` proxies those requests to Deno Deploy before the SPA fallback; change that rewrite target if the API domain changes. Keep the dashboard origin in `CLIENT_ORIGINS` for the API's CSRF checks. Update `PUBLIC_MENU_URL` if the public menu domain changes, then redeploy the API.

## 5. Demo safety checklist

- Rotate the seeded dashboard password before sharing the dashboard publicly.
- Prefer sharing only the public menu in marketing campaigns.
- Never commit `.env` files, MongoDB credentials, or JWT secrets.
- Keep exact HTTPS origins in `CLIENT_ORIGINS`; do not use `*` with credentialed requests.
- Use an Atlas user scoped only to the demo database.
- Back up any data you care about before running `npm run seed`.
- Test login and reload in Safari/Chrome after deploying the dashboard rewrite. Dashboard API calls now use a first-party path, even while the API remains on a separate Deno Deploy domain. Keep `Secure` cookies and the CSRF origin allowlist.

## Cafe acceptance checks

- From the owner dashboard, set the cafe's WhatsApp ordering number and verify it appears in the public menu configuration. Do not use a demo number for customer orders.
- Check product prices, availability, kilogram quantities, and preparation notes in Arabic and English on a mobile screen.
- Create an offer in the dashboard, verify its schedule and public banner, add it to the cart, and compare the displayed total with the saved order and WhatsApp message. Confirm that removing an offer removes its whole bundle.
- Submit private feedback and consented public feedback, confirm only the latter can be approved for display, and check the dashboard totals. Verify that menu views, product views, cart additions, order-button clicks, saved order starts, and staff-confirmed orders have distinct labels.
- Check owner/editor permissions and audit records, then test the final printed QR URL on multiple phones before distributing it.
- Do not run `npm run seed` against a database containing real cafe settings, orders, staff accounts, or feedback.

## Generated marketing assets

The six product images under `menu-web/public/products/` were generated for this prototype and optimized as web JPEGs. They contain no embedded text or third-party logos. The seed assigns one cohesive image direction to each category.

## 6. Hardened VPS Reverse Proxy (Caddy / Nginx)

When hosting `api-server` on a Linux VPS via `api-server/Dockerfile`:

1. Bind the API container strictly to loopback (`-p 127.0.0.1:4000:4000`) so external traffic cannot bypass the reverse proxy.
2. Set `TRUST_PROXY=loopback` (and `MONGO_MAX_POOL_SIZE=20`, `MENU_VERSION_CACHE_TTL_MS=5000`) in the API container environment.
3. Overwrite (do not append) client IP headers at the edge proxy so callers cannot spoof `X-Forwarded-For` to bypass `express-rate-limit`:

```nginx
# Nginx example
location / {
    proxy_pass http://127.0.0.1:4000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

```caddyfile
# Caddy example (Caddy automatically replaces untrusted X-Forwarded-For from external clients)
api.your-domain.com {
    reverse_proxy 127.0.0.1:4000
}
```
