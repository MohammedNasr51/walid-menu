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

- Root directory: `waleed-digital-menu/api-server`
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

- Root Directory: `waleed-digital-menu/menu-web`
- Framework: Vite
- Build command/output are already defined in `vercel.json`

Set:

```text
VITE_API_URL=https://YOUR-APP.YOUR-ORG.deno.net/api
```

The SPA rewrite makes `/waleed-eltantawy` work on direct visits and refreshes.

## 4. Deploy the dashboard to Vercel

Import the repository as another Vercel project:

- Root Directory: `waleed-digital-menu/dashboard-web`
- Framework: Vite

Set:

```text
VITE_API_URL=https://YOUR-APP.YOUR-ORG.deno.net/api
VITE_PUBLIC_MENU_URL=https://YOUR-MENU.vercel.app/waleed-eltantawy
```

Update `CLIENT_ORIGINS` and `PUBLIC_MENU_URL` on Deno Deploy if Vercel assigned different final domains, then redeploy the API.

## 5. Demo safety checklist

- Rotate the seeded dashboard password before sharing the dashboard publicly.
- Prefer sharing only the public menu in marketing campaigns.
- Never commit `.env` files, MongoDB credentials, or JWT secrets.
- Keep exact HTTPS origins in `CLIENT_ORIGINS`; do not use `*` with credentialed requests.
- Use an Atlas user scoped only to the demo database.
- Back up any data you care about before running `npm run seed`.
- Test login in Safari/Chrome. Cross-site dashboard cookies use `Secure; SameSite=None`; strict third-party-cookie blocking can still affect unrelated Vercel and Deno domains. Custom subdomains under one parent domain provide the most reliable production authentication.

## Generated marketing assets

The six product images under `menu-web/public/products/` were generated for this prototype and optimized as web JPEGs. They contain no embedded text or third-party logos. The seed assigns one cohesive image direction to each category.
