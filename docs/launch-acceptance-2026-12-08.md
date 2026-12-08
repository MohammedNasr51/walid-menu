# Cafe launch acceptance — 2026-12-08

This record separates read-only production checks from checks that need cafe-approved facts or authenticated access. No production order, feedback entry, image, or account was changed during this pass.

## Verified on the current deployment

- API `/api/health` returned `200` with `{ "ok": true }`.
- Public menu route and dashboard homepage returned `200`; public menu API returned `200`.
- Public menu API contains 6 categories and 26 products. All 26 have Arabic and English names, descriptions, images, and prices above zero; 23 are available. The configured WhatsApp number is present and working-hours enforcement is enabled.
- Public menu API currently contains 0 kilogram products and 0 active offers. Confirm whether that is intentional before launch, because both were requested by the manager.
- Two Cloudflare R2 product images and three Vercel-hosted product images sampled with `HEAD` returned `200` with image content types. Visual accuracy of the photos still needs the cafe's approval.
- The current live dashboard `/api/health` returns `200 text/html`, showing that the new first-party `/api` rewrite is not yet deployed. After deployment it must return `200 application/json` with `{ "ok": true }`.
- Local browser smoke tests passed in Edge and Playwright WebKit with iPhone 13 emulation: product → cart → saved order request → WhatsApp handoff, and dashboard login → session reload. The browser tests use local mock API responses and do not write live data.
- The full Vitest suite passed before the additional demo-consent regression test was added (77 API, 59 menu, 27 dashboard). TypeScript compilation subsequently passed for all three apps; the dashboard Vite build passed with the browser run. A final menu Vite build and rerun of the new demo test remain unverified because the workspace sandbox blocks esbuild process spawning (`EPERM`) and automatic unsandboxed approval review hit its usage limit.

## Required before the final QR is printed

- [ ] Deploy the dashboard first-party `/api` rewrite. Confirm `https://walid-menu-dashboard.vercel.app/api/health` returns JSON, then log in with a real staff account and reload in Chrome and Safari on real devices.
- [ ] Compare every live product name, price, availability, photograph, and preparation option against the cafe-approved menu. Confirm whether the absence of kilogram products and active offers is intended.
- [ ] Confirm the configured WhatsApp number and working hours with the manager. Check an order outside working hours and one during open hours.
- [ ] With an authorized dashboard account, upload a disposable image to a disposable product or offer, verify the public image loads, replace or remove it, and confirm automatic R2 cleanup. The public R2 image checks above do not prove authenticated upload/deletion is configured.
- [ ] Place one clearly marked test order through the real menu, compare the saved order, calculated total, and WhatsApp text, then cancel the test order in the dashboard. Do this only with the cafe's consent and a test WhatsApp destination.
- [ ] In the dashboard QR page, confirm the encoded URL matches the cafe's final public URL. Scan the actual printed QR on at least two phones before distribution.
- [ ] Confirm MongoDB Atlas backup and restore arrangements for real orders, staff, and feedback.

## Access and source information still needed

- The manager-approved menu/prices, ordering WhatsApp number, working hours, and final QR target were not supplied in the repository.
- Authenticated Deno Deploy, Vercel, Cloudflare R2, dashboard, and MongoDB Atlas settings were not available to inspect. No production credentials should be placed in this document or a chat message.
