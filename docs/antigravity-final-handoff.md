# Waleed Digital Menu — Final Implementation & Agent Handoff

- **Last Updated:** 2027-01-01
- **Repository:** `https://github.com/MohammedNasr51/walid-menu.git` (legacy redirect `waled-menu.git`, branch `main`)
- **Workspace Path:** `E:\work_project\Menu\waleed-digital-menu`
- **Workspace Scope:** Unified across all three apps (`api-server/`, `dashboard-web/`, `menu-web/`). The earlier parallel Codex/Antigravity ownership split in `docs/antigravity-manager-roadmap.md` is complete; future agents may work across all three apps while preserving the contracts below.

---

## 0. Live Deployment, Infrastructure & Current Handoff State

### Live Environments
- **Production Domain (Cloudflare Zone `2a190ca33aabf971d35c78f85f31cb23`):** `waleed-eltantawy.com`
- **Public Menu (Production — Cloudflare Worker `waleedeltantawy`):** `https://waleed-eltantawy.com` (`www.waleed-eltantawy.com` 301-redirects to apex; portfolio/LinkedIn demo branch `vercel-demo` remains on `https://walid-menu.vercel.app`)
- **Dashboard (Production — Cloudflare Worker `waleed-dashboard`):** `https://dashboard.waleed-eltantawy.com` (portfolio/LinkedIn demo branch `vercel-demo` remains on `https://walid-menu-dashboard.vercel.app`)
- **API Server (Production — VPS behind Cloudflare Tunnel `waleed-production`):** `https://api.waleed-eltantawy.com` (health checks `/health` and `/api/health`; Deno Deploy `https://walid-menu.mohamednasr.deno.net` kept during transition)
- **Database:** MongoDB Atlas (ensure `MONGODB_URI` targets `/waleed_menu` explicitly; `maxPoolSize: 10`)
- **Image Storage & Backups (Cloudflare R2 — active & provisioned):**
  - Account ID: `c63cf7cf777999213f66bd6c220a66d7`
  - Media Bucket: `waleed-menu-media` (Region: `EEUR`, Storage Class: `Standard`)
  - Backups Bucket: `waleed-menu-backups` (private, `EEUR`, 30-day object deletion lifecycle + 1-day multipart cleanup)
  - **Custom Domain (active, TLS 1.2+):** `https://media.waleed-eltantawy.com`
  - Legacy Managed Domain (`r2.dev`, kept for existing records): `https://pub-8d12f597aea448e7a0f0d5c6699ffdab.r2.dev`
  - Live `PUT` + `DELETE` smoke test verified via Cloudflare MCP.

### Critical Deployment Env Vars (never commit secrets)
- **Cloudflare Workers (`menu-web` / `waleedeltantawy`):** Build var `VITE_API_URL=https://api.waleed-eltantawy.com/api` (must end with `/api`); Worker var `API_ORIGIN=https://api.waleed-eltantawy.com`.
- **Cloudflare Workers (`dashboard-web` / `waleed-dashboard`):** Worker var `API_ORIGIN=https://api.waleed-eltantawy.com` — proxies same-origin `/api/*` so auth cookies stay first-party on Safari/iOS & Chrome.
- **VPS (`/etc/api.env`) & Deno Deploy (legacy transition):**
  - `CLIENT_ORIGINS=https://waleed-eltantawy.com,https://www.waleed-eltantawy.com,https://dashboard.waleed-eltantawy.com,https://walid-menu.vercel.app,https://walid-menu-dashboard.vercel.app` (strictly HTTPS, comma-separated, no trailing slashes or quotes)
  - `PUBLIC_MENU_URL=https://waleed-eltantawy.com/waleed-eltantawy`
  - `PUBLIC_MENU_ORIGIN=https://waleed-eltantawy.com`
  - `CF_ACCOUNT_ID=c63cf7cf777999213f66bd6c220a66d7`
  - `CF_R2_BUCKET=waleed-menu-media`
  - `CF_R2_PUBLIC_URL=https://media.waleed-eltantawy.com`
  - `CF_R2_LEGACY_PUBLIC_URLS=https://pub-8d12f597aea448e7a0f0d5c6699ffdab.r2.dev` (allows safe R2 auto-cleanup of older images uploaded before the custom domain cutover)
  - `CF_R2_API_TOKEN=<Cloudflare API Token with Account -> Workers R2 Storage -> Edit>` (**Bearer REST API token**, NOT an R2 S3 Access Key/Secret)

### Exact State at Handoff (What to Do Next in a New Chat)
1. **All Sprints 1–3 (OWASP Security Hardening, Performance & Loading-Time Optimization, Bundle Code-Splitting) and final UX polish (branded dashboard loader, menu scroll animations, readable product slugs, clean upload badge) are verified and pushed to `origin/main`** so Deno Deploy and Vercel auto-deploy cleanly.
2. **Ensure Deno Deploy env vars are saved:** Confirm the 4 `CF_*` env vars above (`CF_ACCOUNT_ID`, `CF_R2_BUCKET`, `CF_R2_PUBLIC_URL`, `CF_R2_API_TOKEN`) are configured in Deno Deploy so live R2 uploads and automatic R2 image deletions work in production.
3. **Optional future enhancements:**
   - Attach a custom Cloudflare domain (e.g. `media.waleed-menu.com`) to the R2 bucket for on-the-fly Cloudflare Image Transformations (`/cdn-cgi/image/width=480,...`).
   - Add a Service Worker for offline shell caching alongside the new PWA manifest.
4. **Launch-readiness changes in this commit:** Review publication requires explicit customer opt-in and keeps follow-up contact details private. The production dashboard build uses a first-party `/api` proxy. Before this push, the live dashboard `/api/health` returned HTML. Once Vercel finishes auto-deploying, verify it returns `{ "ok": true }` as JSON, then test a real staff login and reload in Chrome and Safari. A successful push does not itself prove the new deployment is healthy.
5. **Cafe acceptance is still open:** See `docs/launch-acceptance-2026-12-08.md`. The last read-only public API check found 26 products, 0 kilogram products, and 0 active offers; the manager must confirm whether those values are intended. Actual prices, photos, WhatsApp number, hours, and the printed QR still need comparison with cafe-approved sources.
6. **Production R2 app flow is still unverified:** The earlier Cloudflare MCP `PUT`/`DELETE` check proves the bucket is reachable, and two public R2 product images loaded, but it does not prove that an authenticated dashboard upload and deletion succeed with Deno Deploy's current `CF_*` settings. Use the procedure in Section 1.16 below.

---

## 1. Architecture & Completed Features

### 1.1 WhatsApp Ordering, Multi-Unit Pricing & Cart
- **Product units (`Product.salesUnit`):** Supports `"piece"` (positive whole numbers) and `"kg"` (positive decimals `0.01..1000` with at most 2 decimal places; `+/- 0.1 kg` stepper plus direct numeric input).
- **Order persistence (`Order` model & `api-server/src/order-pricing.ts`):**
  - Unique tenant-scoped idempotency `{ tenantId, attemptId }` and human-readable sequential references `{ tenantId, reference }`.
  - Server-side validation & pricing for base prices, `variantGroups`, `extraGroups`, quantities, and offer discounts.
  - Returns formatted Arabic/English WhatsApp checkout message + `wa.me` link. Checkout attempts are explicitly labeled as **order starts / WhatsApp checkout attempts**, never as confirmed sales until a staff member confirms them.
- **Public checkout API:** Rate-limited `POST /api/public/:slug/orders` (`api-server/src/routes/public-order.routes.ts`). Supports scaled multi-bundle offer quantities (`sum(submittedQty) / sum(requiredQty) === integer k`).
- **Dashboard ordering administration (`api-server/src/routes/dashboard-order.routes.ts`):**
  - `GET /api/dashboard/orders` & `PATCH /api/dashboard/orders/:id/status` (`OrdersPage.tsx`).
  - Owner-only `GET/PATCH /api/dashboard/ordering-settings` (`OrderingSettingsPage.tsx`) for the WhatsApp ordering number and configurable footer social media links (`facebook`, `instagram`, `tiktok`, `whatsapp`).
- **Menu Cart (`menu-web/src/cart.ts`, `CartDrawer.tsx`, `QuantityStepper.tsx`):**
  - Adding the same product with identical selected options and trimmed note merges into the existing line and increments quantity instead of duplicating the item.
  - Adding an offer packs it as a single `CartLine` (`offerItems` + integer `quantity`) displaying the offer image and an editable quantity stepper (`1, 2, 3...`).
  - Dynamic tenant slug resolution via `getTenantSlug()` in `menu-web/src/utils.ts` (no hardcoded slug).

### 1.2 Phase A — Staff Accounts, Permissions & Complete Audit Log
- **Roles:** `owner` and `editor` (legacy seeded owner remains fully usable).
- **Staff lifecycle (`api-server/src/routes/dashboard-staff.routes.ts`, `StaffPage.tsx`):**
  - Owner-only `GET/POST /api/dashboard/staff`, `PATCH /api/dashboard/staff/:id/status`, `POST /api/dashboard/staff/:id/reset-password`.
  - Generates a one-time `temporaryPassword` shown once to the owner, sets `mustChangePassword: true`, and blocks dashboard usage until changed via `POST /api/auth/change-password` (`ChangePasswordPage.tsx`).
  - Disabling or resetting an editor increments `tokenVersion`, immediately invalidating active sessions.
  - Editors cannot access staff management, audit logs, or ordering/social settings (`requireOwner` middleware).
- **Complete Audit Log (`api-server/src/audit.ts`, `dashboard-audit.routes.ts`, `AuditLogsPage.tsx`):**
  - Records tenant-scoped create/update/delete/restore/status/password actions across branding, categories, products (including `variantGroups` and `extraGroups`), locations, orders, ordering settings, staff, offers, and publications.
  - Strips sensitive fields (passwords, tokens, cookies, secrets) and truncates inline image data URLs.
  - Legacy `AuditLog` entries render cleanly with a legacy badge.

### 1.3 Phase B — Anonymous Analytics & E-Menu Experience Feedback
- **Public endpoints (`api-server/src/routes/public-insights.routes.ts`, `menu-web/src/insights.ts`):**
  - Rate-limited `POST /api/public/:slug/events` (`menu_view`, `product_view`, `add_to_cart`, `checkout_click`) aggregated into `AnalyticsBucket` without PII.
  - Rate-limited `POST /api/public/:slug/feedback` (`rating: "better" | "same" | "worse"`, optional `comment` <= 500 chars, optional `name` <= 100 chars, optional `phone` 6–20 digits for follow-up on issues; `.strict()` still rejects unknown keys like `email`).
- **Dashboard views (`api-server/src/routes/dashboard-insights.routes.ts`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`):**
  - `GET /api/dashboard/analytics` with date-range presets; derives `mostRequestedProducts` strictly from saved `Order` snapshots and clearly distinguishes WhatsApp checkout clicks from staff-confirmed orders.
  - `GET /api/dashboard/feedback` aggregates totals, percentages, and newest-first comments/follow-up contact entries (with optional `contactName` & `contactPhone`).
- **Public menu feedback (`menu-web/src/components/FeedbackSection.tsx`):**
  - Bilingual anonymous e-menu experience prompt:
    - AR: *"هل أعجبتك تجربة المنيو الإلكتروني؟"* (`أعجبتني` / `جيدة` / `تحتاج تحسين`)
    - EN: *"Did you enjoy the experience of this e-menu?"* (`Liked it` / `Okay` / `Needs work`)
  - Maps to the preserved API enum (`better` / `same` / `worse`).

### 1.4 Phase C — Offers & Promotional Swiper Slider
- **Pricing & status engine (`api-server/src/offer-pricing.ts`):**
  - Computes percentage and proportionally allocated fixed discounts with zero rounding drift.
  - Resolves offer status (`active`, `scheduled`, `expired`, `disabled`, `unavailable_items`) and validates required options, single-choice limits, duplicates, and unit-compatible quantities so stale/drifted offers are excluded from the public menu.
- **Dashboard management (`api-server/src/routes/dashboard-offer.routes.ts`, `OffersPage.tsx`):**
  - Full CRUD, sort ordering, enable/disable toggle, scheduling (`validFrom` / `validTo`), direct HD image upload to Cloudflare R2 (up to 8 MB via `ImageUploadField.tsx`, saving the public R2 URL in MongoDB), and live customer cart preview.
- **Public menu slider (`menu-web/src/components/OffersBanner.tsx`):**
  - Powered by `swiper` (`Autoplay` 5s, `Pagination`, `A11y`), using `loop` for 3+ offers and `rewind` for 2 offers.
  - Uniform slide heights across all offers via stretched `.swiper-wrapper` / `.swiper-slide` flex layout, prev/next circular buttons, pagination bullets, and mobile bottom margin (`margin: 18px 0 26px`).

### 1.5 Product Extras (Dashboard & Public Menu)
- **Dashboard (`dashboard-web/src/components/CreateResourceModal.tsx`):**
  - Added **إضافة إضافات** switch alongside featured, discount, and sizes.
  - Displays an **الإضافات والأسعار** editor with bilingual name + extra price rows and a one-click **إضافات مستخدمة سابقًا** quick-pick chip bar populated from existing extras across the tenant's products.
  - Persists to `Product.extraGroups` (`type: "multi"`, `required: false`) so server-side pricing, cart merging, WhatsApp summaries, and offers work natively.
- **Public Menu (`menu-web/src/components/ProductModal.tsx`):**
  - Required `variantGroups` (e.g., sizes) remain visible immediately.
  - Optional `extraGroups` collapse behind an interactive **الإضافات / Extras** button with a live selected count + `+ price` badge and rotating chevron; clicking opens the extras list and selecting any extra updates the live product total immediately.

### 1.6 Branding, Icons, Dark Mode, Footer & UI Polish
- **Icons:** Migrated 100% of icons in `menu-web` and `dashboard-web` to `react-icons` (`react-icons/lu` and `react-icons/fa6`), removing `lucide-react` and raw Unicode glyph icons.
- **Cohesive Brand Identity (`menu-web/src/styles.css`, `dashboard-web/src/crud.css`):**
  - Unified teal (`#103f3e` / `#186462`), gold (`#cd914d` / `#eac28f`), and cream/dark surfaces across custom scrollbars, `::selection`, `:focus-visible`, form focus glows, `caret-color`, `accent-color`, autofill, tap highlights, and `<html data-theme>` / `<meta name="theme-color">` syncing.
- **Dark Mode:** Fixed `CartDrawer`, form inputs, accents, badges, offers pagination, and skeletons for full light/dark parity.
- **Footer (`menu-web/src/components/Footer.tsx`):**
  - Renders dashboard-configured social links (Facebook, Instagram, TikTok, WhatsApp) plus a compact frosted developer attribution strip crediting **Mohamed Nasr El Khoreby** (`محمد نصر الخريبي`, WhatsApp, LinkedIn, GitHub, Email).
- **Icon Alignment & Desktop Button Fixes:**
  - Centered all circular/square icon buttons (removed legacy `.price svg { margin-inline-start: auto }`, reset `padding: 0` on small icon buttons, fixed mobile `.language-button` padding override, set block SVG alignment while preserving inline icons in `Locations`).
  - Scoped `.brand > button, .hamb` strictly to `@media (max-width: 900px)` in `dashboard-web/src/crud.css` so mobile drawer buttons do not appear on desktop.
- **Refined Loading Skeletons (`MenuSkeleton.tsx`, `PageTitle.tsx`):**
  - Theme-aware (`data-theme`), RTL/LTR-aware, structured multi-section skeletons with consistent spacing between every element on desktop and mobile.

### 1.7 Dashboard & Menu Polish (2026-12-01)
- **Sidebar & Customer View Mode:** Hidden visible scrollbar on the dashboard sidebar while keeping scrollability; removed admin-enforced Grid/List layout from `BrandingPage.tsx` and moved a persisted Grid/List view toggle (`localStorage["menu-view-mode"]`) directly to the public menu header.
- **Human-Friendly Arabic Errors (`dashboard-web/src/api/errors.ts`):** Centralized translation of API errors, Zod issues (with Arabic field labels), Mongoose errors, HTTP status codes, and network failures, paired with explicit Arabic form validation across every dashboard form.
- **Confirmation Modals & Offer Date Guards:** Protected offer deletion, order cancellation, editor disabling, and editor password reset with `ConfirmDialog`. Enforced non-past `validFrom`/`validTo` and `validFrom <= validTo` on both UI (`OffersPage.tsx`) and backend (`dashboard-offer.routes.ts`).
- **Sorting & Filtering:** Added resource sorting/filtering (`resourceFilter.ts`) to dashboard Categories, Products, and Locations pages, plus bilingual filter chips & sort dropdown (`productSearch.ts`) to the public menu.
- **Semantic Colors, Plain-Arabic Logs & Recharts (`recharts@3.11.3`):** Added semantic icon/badge tones across Overview, Analytics, Audit Logs, Feedback, Orders, Staff, and Settings; rewrote Audit Logs (`auditFormat.ts`) into plain Arabic with zero raw JSON; added Recharts Donut/Bar/Area charts to Feedback, Overview, and Analytics (`ChartHost.tsx`); refined Orders, WhatsApp & Social Settings, Staff, and Overview welcome banner.

### 1.8 Cloudflare R2 HD Image Uploads & Optional Feedback Contact Info (2026-12-02 / 2026-12-03)
- **Cloudflare R2 Direct Uploads (`api-server/src/cloudflare-storage.ts`, `dashboard-upload.routes.ts`):**
  - Replaced manual image URL inputs across **Products** (`CreateResourceModal.tsx`), **Offers** (`OffersPage.tsx`), and **Branding Logo** (`BrandingPage.tsx`) with a unified drag-and-drop / click HD uploader (`dashboard-web/src/components/ImageUploadField.tsx`).
  - Authenticated endpoint `POST /api/dashboard/uploads/image?folder=products|offers|branding` (`express.raw({ type: () => true, limit: "9mb" })`).
  - Raised max upload limit to **8 MB** (`MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024`) to support HD product photography while strictly validating both declared MIME type and binary magic bytes (allows genuine `JPG`, `PNG`, `WebP`, `AVIF`, `GIF`; blocks spoofed files & SVGs).
  - Uploads directly via native `fetch()` to `PUT https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/tenants/${tenantId}/${folder}/${uuid}.${ext}` with `Cache-Control: public, max-age=31536000, immutable` (zero S3 SDK deps; works identically on Node 22 and Deno Deploy).
  - Stores only the resulting public R2 URL in MongoDB (`Product.image`, `Offer.image`, `Branding.logo`).
  - Full Arabic error translations for R2 upload errors in `dashboard-web/src/api/errors.ts`.
- **Optional Customer Name & Phone on Feedback (`Feedback` model, `public-insights.routes.ts`, `dashboard-insights.routes.ts`):**
  - Added optional `contactName` (max 100 chars) and `contactPhone` (max 30 chars) to `Feedback` in `api-server/src/models.ts`.
  - Updated `publicFeedbackSchema` in `public-insights.routes.ts` to accept optional `name` and `phone` (validates 6–20 digits only when provided; remains `.strict()` so unknown fields such as `email` are still rejected).
  - Updated `menu-web/src/components/FeedbackSection.tsx` and `menu-web/src/insights.ts` with optional **الاسم (اختياري) / Name (optional)** and **رقم الهاتف (اختياري) / Phone number (optional)** fields and a clear bilingual note explaining they are optional for following up on menu issues.
  - Updated `dashboard-web/src/pages/FeedbackPage.tsx` (and `dashboard-insights.routes.ts`) so feedback entries with a comment, name, or phone appear in recent feedback with a customer name pill and clickable `tel:` phone badge.

### 1.9 R2 Auto-Cleanup, HD Photo Spotlight, Cart Warning Polish & iPhone X Dashboard Fixes (2026-12-03)
- **Automatic Cloudflare R2 Image Cleanup (`api-server/src/cloudflare-storage.ts`, `api-server/src/media-cleanup.ts`, `dashboard.routes.ts`, `dashboard-offer.routes.ts`, `dashboard-upload.routes.ts`, `ImageUploadField.tsx`):**
  - Added URL-normalized, strictly tenant-scoped `extractTenantR2ObjectKey` and `deleteImageFromCloudflare` (blocks cross-tenant URLs and path traversal; live PUT → DELETE verified against `waleed-menu-media`).
  - Added `cleanupUnusedTenantImage` reference guard that checks active `Product`, `Offer`, and `Branding` docs before deleting from R2 so duplicated products sharing an image never break each other.
  - Wired automatic R2 cleanup on `DELETE /api/dashboard/products/:id` (clears deleted product's `image`), `PATCH /api/dashboard/products/:id`, `PATCH /api/dashboard/branding`, `DELETE /api/dashboard/offers/:id`, and `PATCH /api/dashboard/offers/:id`.
  - Added authenticated `DELETE /api/dashboard/uploads/image` and wired `ImageUploadField.tsx` to immediately clean up unsaved session uploads if the user clicks **إزالة** or replaces an image before saving.
- **Cart Offer Warning & Name Preservation (`menu-web/src/cart.ts`, `CartDrawer.tsx`, `styles.css`):**
  - Persisted localized `offerTitle` and `productName` on `CartLine` and removed all raw MongoDB ObjectId fallbacks in `reconcileCart` (even for older `localStorage` cart entries).
  - Upgraded the cart warning banner with an icon header, structured item list, styled **إزالة الأصناف غير المتاحة** button, dark-mode parity, and explicit unavailable card state instead of showing `0.00 ج.م.` for ended offers.
- **HD Product & Offer Photography Showcase + Full-Screen Lightbox (`ProductModal.tsx`, `OffersBanner.tsx`, `styles.css`):**
  - Elevated the Product Modal photo canvas (`48%` desktop width, `clamp(270px, 44dvh, 390px)` mobile hero), added discount badge, frosted close button, and tap/click full-screen HD `.photo-lightbox` (**عرض كاملة / Full photo**, Escape-to-close).
  - Upgraded `OffersBanner.tsx` with the same HD full-screen lightbox (including offer title, discounted price, quick **أضف العرض للسلة** CTA, and automatic Swiper autoplay pause/resume).
  - Polished desktop `.offer-slide` to a balanced `clamp(300px, 31vw, 356px)` height with vertically centered `.offer-copy`, subtle divider, and warm gold ambient glow (eliminating the dead middle gap on square HD photos), plus a compact split photo-on-top mobile card layout (`clamp(168px, 24dvh, 200px)` photo header).
- **Dashboard Mobile Overflow & Sidebar Outside-Click Close (`DashboardLayout.tsx`, `crud.css`, `identity.css`):**
  - Eliminated horizontal overflow on iPhone X (`375×812`) across the Offers page and Add Product modal (**الأحجام والأسعار** & **الإضافات والأسعار**) by adding explicit `grid-template-columns: minmax(0, 1fr)` on all single-column grid containers, `min-width: 0; max-width: 100%` on form controls, single-column `.size-row` stacking below `700px`, and wrapping card footer actions (verified live at `375×812` with `0` overflow).
  - Added dimmed mobile `.sidebar-backdrop`, `document` `pointerdown` outside-click detection (`asideRef` + `hambRef`), and `Escape`-key handling in `DashboardLayout.tsx` so clicking/tapping anywhere outside the mobile sidebar closes it immediately.

### 1.10 OWASP Security Hardening, Performance & UX Sprints 1–3 (2026-12-04)
- **Sprint 1 — Loading-Time & Media Quick Wins:**
  - Removed `{ cache: "no-store" }` in `menu-web/src/App.tsx` and added a 10-minute versioned `localStorage` SWR cache (`waleed-menu-cache-v1:<slug>`) feeding React Query `initialData` for instant repeat visits.
  - Replaced render-blocking CSS `@import` Google Fonts with `<link rel="preconnect">` (Fonts, Deno Deploy API, R2 CDN) and `<link rel="stylesheet">` in `menu-web/index.html` and `dashboard-web/index.html`.
  - Added client-side HD WebP optimization (`dashboard-web/src/utils/imageOptimize.ts`, max `1600px` for products/offers, `512px` for logos, `quality: 0.86`, preserving GIFs) inside `ImageUploadField.tsx`.
  - Added `decoding="async"` and hero `fetchPriority="high"` image hints in `ProductCard.tsx` and `Header.tsx`.
  - Added OWASP browser security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) in `menu-web/vercel.json` and `dashboard-web/vercel.json`, and pruned unused frontend packages (`lucide-react`, `i18next`, `react-i18next`, `react-router-dom`, `react-hook-form`, `@hookform/resolvers`, `zod`).
- **Sprint 2 — OWASP API Security Hardening:**
  - Added `requireSameOriginCsrf` middleware (`api-server/src/middleware/csrf.ts`) enforcing `Origin`/`Referer` allowlisting and production `X-Requested-With: fetch` header validation (sent by `dashboard-web/src/api/client.ts`), tightened `express.raw` upload MIME filter, hardened Helmet CSP, and reduced global `express.json` limit to `1mb`.
  - Added Zod allowlist schemas (blocking `javascript:` URLs, negative prices, and mass-assignment fields) and `ObjectId.isValid` guards across `branding`, `categories`, `products`, and `locations` routes in `api-server/src/routes/dashboard.routes.ts`.
  - Added rate limits on `POST /api/dashboard/uploads/image` (`40 / 15 min`) and `POST /api/auth/change-password` (`10 / 15 min`), bounded `GET /api/dashboard/orders` (`limit` default `200`, max `500`), added structured security warning logs for failed logins & CSRF blocks, and added 5 OWASP unit tests in `api-server/tests/security-hardening.test.ts`.
- **Sprint 3 — Bundle Code-Splitting, DB/ETag Tuning & UX Polish:**
  - Configured `React.lazy` + `<Suspense>` + Vite `manualChunks` across `dashboard-web` (`892 kB` → `234 kB` app + `51 kB` react-vendor initial JS; `charts-vendor` isolated to `489 kB` on-demand; zero >500 kB chunk warnings) and `menu-web` (`411 kB` → `236 kB` app + `51 kB` react-vendor initial JS; `swiper-vendor`, `ProductModal`, `CartDrawer`, `OffersBanner`, `FeedbackSection` lazy-loaded).
  - Added floating Add-to-Cart confirmation toast (`menu-web/src/App.tsx`), shareable readable product slug deep links (`?product=mango-kunafa` via `api-server/src/slug.ts` & `menu-web/src/utils.ts`, backwards-compatible with `_id`) with a Share/Copy Link button in `ProductModal.tsx`, and PWA manifest (`menu-web/public/manifest.webmanifest`).
  - Added GPU-composited scroll-reveal animations (`menu-web/src/components/ScrollReveal.tsx` + `IntersectionObserver` on `ProductCard.tsx`, `Locations`, `FeedbackSection`, `Footer`) and a smooth `OffersBanner` entrance with matching shimmer `<Suspense>` fallback (respecting `prefers-reduced-motion`).
  - Portaled both `OffersBanner.tsx` and `ProductModal.tsx` `.photo-lightbox` viewers directly to `document.body` (`createPortal`, `100vw × 100dvh`, `z-index: 120`) so animated `transform` ancestors (`ScrollReveal` / `offers-banner`) never trap `position: fixed` full-screen photo overlays.
  - Added branded animated initial Dashboard splash loader (`dashboard-web/src/components/BrandLoader.tsx` — animated logo medallion, dual-tone teal/gold rotating halo, and 3 bouncing dots).
  - Simplified `ImageUploadField.tsx` upload feedback to a plain employee-friendly **تم رفع الصورة بنجاح** badge (removed technical "Cloudflare R2" labels).
  - Added compound MongoDB indexes (`{ tenantId: 1, deletedAt: 1, sortOrder: 1 }` on `Product` & `Category`, `{ tenantId: 1, visible: 1, sortOrder: 1 }` on `Location`) and weak `ETag` / `304 Not Modified` support on `GET /api/public/:slug/menu`.

### 1.11 PWA Branded Splash, Identity Defaults & Configurable Footer, Super-Admin Roles/RBAC & Role-Prominent Audit Logs (2026-12-04)
- **PWA Branded Green Splash (`menu-web/public/manifest.webmanifest`, `menu-web/index.html`, `menu-web/src/pwa.ts`, `menu-web/src/App.tsx`):**
  - Set `background_color` and `theme_color` to `#186462` (exact corner match to `public/logo.png`).
  - Added a CSP-safe standalone-only `#pwa-splash` overlay (`@media (display-mode: standalone)` + `html.pwa-standalone` for iOS Safari) displaying the logo on `#186462` with 3 white bouncing loading dots only, dismissed smoothly once initial menu data resolves.
- **Identity Defaults & Configurable Footer (`api-server/src/branding-defaults.ts`, `dashboard.routes.ts`, `dashboard-web/src/pages/BrandingPage.tsx`, `menu-web/src/components/Footer.tsx`):**
  - Added `GET /api/dashboard/branding/defaults` and a confirmed **استعادة البيانات الافتراضية** action in `BrandingPage.tsx` so admins can restore default business info, logo, colors, fonts, and footer copy into the form before saving.
  - Added `Branding.footer` (`tagline`, `note`, `showLogo`, `showShareButton`) editable in `BrandingPage.tsx` (with a live preview and explicit pointer to **واتساب والتواصل** so social media links are never duplicated, while keeping the developer attribution strip untouched in `Footer.tsx`).
- **Super-Admin Roles/Rules, Staff Role Assignment & Prominent Role in Audit Logs (`api-server/src/models.ts`, `permissions.ts`, `routes/dashboard-roles.routes.ts`, `dashboard-web/src/pages/RolesPage.tsx`, `StaffPage.tsx`, `AuditLogsPage.tsx`):**
  - Added `Role` model and section-level RBAC (`none` / `view` / `edit`) across all 13 dashboard sections (`overview`, `branding`, `categories`, `products`, `offers`, `orders`, `ordering_settings`, `analytics`, `feedback`, `locations`, `qr`, `staff`, `audit_logs`), enforced via `requirePermission` / `requireAnyPermission` across backend routes and `canViewSection` / `canEditSection` across dashboard navigation and pages.
  - Added Super-Admin-only **الأدوار والصلاحيات** page (`RolesPage.tsx` + `GET/POST/PATCH/DELETE /api/dashboard/roles`) with quick presets and a per-section permission matrix.
  - Updated `StaffPage.tsx` (`POST /api/dashboard/staff` + `PATCH /api/dashboard/staff/:id/role`) so admins assign a role when creating an employee and can change an employee's role later.
  - Updated `AuditLog` (`actorRoleName`) and `AuditLogsPage.tsx` / `auditFormat.ts` to show a prominent styled **الدور: ...** pill on every log entry and a role filter dropdown in the audit toolbar.

### 1.12 Audit Pagination & Calendar Periods, UI Polish, Interactive Demo Sandbox & Dashboard PWA (2026-12-05)
- **Dashboard UI Polish (`dashboard-web/src/crud.css`, `StaffPage.tsx`, `OverviewPage.tsx`, `FeedbackPage.tsx`):**
  - Fixed mobile audit toolbar grid wrapping, prevented `.staff-avatar` 2-letter initials from splitting across lines, replaced the long permission text under the Staff role selector with compact `.staff-role-chips` pills, styled `.ordering-settings-card select` / `.staff-role-select` consistently, and layered Recharts donut `<Tooltip>` above `.donut-center`.
- **Audit Log Date/Role Filtering, Infinite Scroll & Go-to-Top (`api-server/src/routes/dashboard-audit.routes.ts`, `AuditLogsPage.tsx`, `ScrollToTop.tsx`):**
  - Added server-side `from`/`to` calendar filtering, `role` filtering, and `skip`/`limit` pagination (`{ logs, hasMore, nextSkip }`).
  - Converted `AuditLogsPage.tsx` to `useInfiniteQuery` (25 logs per page) with an `IntersectionObserver` auto-load sentinel and added a floating `ScrollToTop` progress button inside `DashboardLayout.tsx`.
- **Calendar Timeframes & Monthly Chart Aggregation (`dashboard-web/src/dateRange.ts`, `components/PeriodFilter.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `OverviewPage.tsx`):**
  - Added `PeriodFilter` supporting `اليوم`, `هذا الأسبوع`, `هذا الشهر`, `آخر 30 يومًا`, `هذه السنة`, and `فترة محددة` (specific Day / Week / Month / Year / custom From–To range), plus `aggregateSeries` to automatically aggregate spans > 62 days by month across Analytics and Overview.
  - Added `<PeriodFilter>` (`كل الفترات` by default) to `FeedbackPage.tsx` and quick timeframe tabs (`اليوم`, `آخر 7 أيام`, `هذا الشهر`, `هذه السنة`) to `OverviewPage.tsx`.
- **Interactive Demo Sandbox & Clean Employee Login (`dashboard-web/src/demo/demoSandbox.ts`, `api/client.ts`, `LoginPage.tsx`, `DashboardLayout.tsx`):**
  - Added a one-click **جرّب لوحة التحكم (وضع تجريبي تفاعلي)** button on `LoginPage.tsx` (and direct `?demo=1` URL activation for LinkedIn/portfolio sharing) that runs all CRUD operations, role management, local image uploads (`URL.createObjectURL`), and audit logging purely in memory with zero MongoDB or Cloudflare R2 writes, alongside a top sandbox banner with **إعادة ضبط البيانات** and **خروج**.
  - Cleared pre-filled admin credentials from `LoginPage.tsx` so real login is strictly for staff/admin accounts.
- **Dashboard PWA (`dashboard-web/public/manifest.webmanifest`, `dashboard-web/index.html`, `dashboard-web/src/pwa.ts`, `dashboard-web/src/App.tsx`):**
  - Made `dashboard-web` an installable standalone PWA with `#186462` background/theme color and a CSP-safe standalone `#pwa-splash` overlay (logo + 3 animated white dots).

### 1.13 Working Hours Enforcement, Always-Arabic WhatsApp Orders, Real Smart Badges, Feedback WhatsApp & Full SEO (2026-12-07)
- **Cafe Working Hours & Configurable Closed Messages (`api-server/src/working-hours.ts`, `models.ts`, `dashboard-order.routes.ts`, `public-order.routes.ts`, `OrderingSettingsPage.tsx`, `menu-web/src/workingHours.ts`, `App.tsx`, `CartDrawer.tsx`):**
  - Added `Tenant.workingHours` (`enabled`, `timezone: "Africa/Cairo"`, `openTime`, `closeTime`, `days`, bilingual `bannerTitle`, `bannerMessage`, `cartMessage`) with full overnight shift support (e.g., `10:00` → `02:00`).
  - Rearranged `OrderingSettingsPage.tsx` with WhatsApp & Social Links side-by-side on top and a full-width, 2-column **مواعيد عمل الكافيه والطلبات** card below (schedule, weekday pills, live preview, and grouped bilingual closed-message editors; Cairo timezone locked automatically).
  - Enforced working hours server-side on `POST /api/public/:slug/orders` (returns HTTP `403` `OUTSIDE_WORKING_HOURS`), and added live 30s-refreshed Clock-badged polite & excited notices in both the menu top banner and `CartDrawer.tsx` while disabling WhatsApp checkout outside hours.
- **Always-Arabic Structured WhatsApp Order Messages (`api-server/src/order-pricing.ts`, `tests/orders.test.ts`):**
  - Updated `buildWhatsappMessage` so every WhatsApp order is formatted in clear, structured **Arabic** (even when the customer browses in English) with visual dividers, bold headings, numbered items, quantities/units, options, notes, offer savings, bold total, and fill-in-the-blank delivery details.
- **Real Auto-Calculated Smart Product Badges + Dashboard Toggle (`api-server/src/product-badges.ts`, `public.routes.ts`, `BrandingPage.tsx`, `ProductCard.tsx`, `productSearch.ts`, `App.tsx`):**
  - Dynamically computes real `most_ordered` (top 5 non-cancelled orders in last 30 days, min 2), `most_viewed` (top 5 `product_view` counts in last 30 days, min 5), and `new` (`createdAt` within 14 days), while stripping legacy static popularity/new tags.
  - Added **«إظهار الشارات التلقائية للمنتجات»** (`Branding.showSmartBadges`) checkbox in `BrandingPage.tsx` so staff can show/hide badges and corresponding menu filter chips anytime.
- **Feedback WhatsApp Chat & Developer Portfolio Link (`dashboard-web/src/pages/FeedbackPage.tsx`, `menu-web/src/components/Footer.tsx`):**
  - Converted optional customer phone chips in `FeedbackPage.tsx` from `tel:` to WhatsApp chat links (`https://wa.me/...`, normalizing Egyptian `01XXXXXXXXX` numbers).
  - Updated `Footer.tsx` developer strip to feature WhatsApp + Portfolio (`https://mohamed-nasr-front-end.vercel.app/`), replacing LinkedIn/GitHub/Email.
- **Comprehensive Menu SEO (`menu-web/index.html`, `public/robots.txt`, `public/sitemap.xml`, `vercel.json`, `src/seo.ts`, `api-server/src/routes/public.routes.ts`):**
  - Added `robots.txt`, static `sitemap.xml`, and live dynamic `GET /api/public/:slug/sitemap.xml` listing all active product deep links (`?product=<slug>`).
  - Upgraded `index.html` with rich Arabic/English meta description, keywords, canonical link, absolute HTTPS Open Graph & Twitter Card tags, static `Bakery` JSON-LD, and `<noscript>` fallback.
  - Added runtime `applyDynamicSeo` (`src/seo.ts`) syncing `<title>`, meta, canonical, Open Graph, and Schema.org `@graph` (`Bakery`, `Menu`, `MenuSection`, `MenuItem`, `OpeningHoursSpecification`, `Product`, `BreadcrumbList`) on load, language switch, category change, and product modal open, plus localized image `alt` attributes on `ProductCard.tsx`.

### 1.14 Sonner Toasts, UI Polish, Sticky Navigation, Skeleton Fixes & Version-Keyed Menu Caching (2026-12-07)
- **Modern `sonner` Notifications (`menu-web` & `dashboard-web`):**
  - Replaced `menu-web`'s custom `.cart-toast` timer/markup and redundant `dashboard-web` inline `.status-message.success` banners with `sonner` (`<Toaster position="top-center" richColors closeButton />`, `.brand-sonner-toast` styling).
  - Added toast notifications across cart add/remove/offer/clear/checkout-error actions, product share copy, feedback submission, auth/password changes, demo reset, image uploads, publishing, QR/menu link copies, branding saves/defaults restore, resources CRUD/duplication, offers CRUD/reorder/status, orders status updates, ordering settings, staff management, and role management (keeping inline form validation errors intact).
- **Hide Product Image Containers Completely When Disabled (`ProductCard.tsx`, `ProductModal.tsx`, `CartDrawer.tsx`, `styles.css`):**
  - Omitted `.product-art`, `.modal-art`, and regular `.cart-product-image` DOM wrappers whenever `branding.showProductImages` is `false` (adding `.no-image` / `.modal-no-image` single-column layouts and rendering discount/unavailable pills inline inside `.tags` / `.modal-inline-badges`).
- **Floating Hanging "Closed Now" Sign (`ClosedFloatingBadge.tsx`, `App.tsx`, `CartDrawer.tsx`, `styles.css`):**
  - Replaced both the main-page `.closed-hours-banner` and inline `.cart-closed-notice` with an animated hanging SVG storefront sign (`مغلق الآن` / `CLOSED NOW`) featuring a click/tap popover showing schedule details and next open time, while keeping the disabled WhatsApp checkout button text intact.
- **Sticky Navbars, Mobile Badge Wrapping & Skeleton Fixes (`Header.tsx`, `menu-web/src/styles.css`, `dashboard-web/src/styles.css`, `PageTitle.tsx`, `crud.css`):**
  - Wrapped `.tags` pills cleanly onto multiple lines on narrow screens so 3+ badges never crush text onto one line.
  - Split `.site-header` from `.hero-band` in `Header.tsx` and switched `body` to `overflow-x: clip`, pinning the theme/language navbar cleanly above the sticky `.category-sidebar` (`--nav-h` responsive offsets).
  - Made `dashboard-web` `.content > header` sticky with frosted backdrop above scrolled pages, fixed the `.dashboard-skeleton .skeleton` CSS specificity bug that collapsed stat/row skeletons to `0px`, and added `.skeleton-page-head` + 4 stat card placeholders in `PageTitle.tsx`.
  - Fixed `menu-web`'s `@media (max-width: 520px) .shell` shorthand (`padding-inline: 14px`) so `.shell.skeleton-main` keeps top breathing room above the offers banner skeleton.
- **Instant Dashboard Updates with Version-Keyed Server Caching (`api-server/src/menu-cache.ts`, `models.ts`, `public.routes.ts`, `dashboard*.routes.ts`, `menu-web/src/App.tsx`):**
  - Added `cacheVersion` on `MenuPublication` and in-memory `menu-cache.ts` (`5 min` TTL, version-keyed across Deno Deploy isolates). `GET /api/public/:slug/menu` checks `MenuPublication` first and serves cached JSON or `304 Not Modified` without re-querying products, categories, offers, orders, or analytics buckets on cache hits.
  - Set `Cache-Control: public, max-age=0, must-revalidate` + `ETag` on `/:slug/menu` and `/:slug/offers`, and hooked `bumpMenuCacheVersion` / `invalidateMenuCache` into all dashboard menu/branding/offer/ordering-settings mutations and `POST /publication/publish`.
  - Switched `menu-web` `useQuery` from `initialData` + `initialDataUpdatedAt` to `placeholderData: cachedMenu?.data`, `staleTime: 5 * 60_000`, `refetchOnWindowFocus: false`, and `fetch(..., { cache: "no-cache" })` for instant paint from `localStorage`, zero tab-switch request spam, and immediate updates on reload after dashboard saves/publish.
- **Menu Ordering UX, Public Reviews Marquee, Delivery-Only Status Bar & Dashboard Polish (2026-12-08):**
  - **Local Favorites & Quick-Add Card Stepper (`ProductCard.tsx`, `productSearch.ts`, `App.tsx`, `styles.css`):** Added `localStorage`-persisted heart favorite toggles on product cards + a `المفضلة` / `Favorites` filter chip with live count across categories, plus a `+ أضف` / `- qty +` inline stepper on simple available products (no required variants/extras).
  - **Cart Ordering, Clickable Product Links & Smooth Customer Details (`cart.ts`, `CartDrawer.tsx`, `order-pricing.ts`, `public-order.routes.ts`, `models.ts`):** Prepended newly added/incremented items to the top of the cart, made cart product names close the drawer and open `ProductModal` (`?product=<slug>`), and added a smooth CSS Grid (`0fr -> 1fr`) collapsible customer details drawer (Delivery vs. Branch Pickup, Name, Phone, Address; no branch selector since single-branch) persisted in `localStorage` and saved on orders.
  - **Compact, Broken-Glyph-Free WhatsApp Message (`api-server/src/order-pricing.ts`):** Removed 4-byte emojis (fixing `` diamonds on Windows WhatsApp Desktop) and `1.`/`•` Markdown list triggers (fixing vertical gaps and RTL bullet misalignment), combining Quantity + Price on one line with item count in the header.
  - **Delivery-Only Working Hours & Sticky Nav Status Bar (`working-hours.ts`, `workingHours.ts`, `ClosedFloatingBadge.tsx`, `Header.tsx`, `OrderingSettingsPage.tsx`, `styles.css`):** Clarified working hours apply to online/delivery ordering only, fixed `pickCustom` so Arabic custom messages never leak into English mode, and moved the closed notice into the sticky header as a centered status pill on desktop (`> 720px`) and a slim full-width docked bar on mobile (`<= 720px`) with dropdown hours popover and adjusted `--nav-h`.
  - **Public Approved Guest Reviews Infinite Marquee (`models.ts`, `permissions.ts`, `audit.ts`, `dashboard-insights.routes.ts`, `public.routes.ts`, `FeedbackPage.tsx`, `demoSandbox.ts`, `FeedbackSection.tsx`, `styles.css`):** Added admin `PATCH /feedback/:id/approval` toggle (with audit log + cache bump) and exposed up to 12 approved reviews (excluding `contactPhone`) on `GET /:slug/menu`. Rendered them above the menu feedback form as an infinite auto-gliding, touch/mouse-swipeable marquee with uniform `224px` card height, fixed responsive width (`310px` desktop / `min(272px, calc(100vw - 48px))` mobile), 4-line text clamping, and a `"اقرأ المزيد"` / `"Read more"` modal for long reviews.
  - **Dashboard Refetch Loading States & Sonner Toast Polish (`OverviewPage.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `AuditLogsPage.tsx`, `LoginPage.tsx`, `ImageUploadField.tsx`, `BrandingPage.tsx`, `StaffPage.tsx`, `RolesPage.tsx`, `crud.css`, `menu-web/src/styles.css`):** Replaced the Overview chart `"لا توجد بيانات"` flash with shimmer bar skeletons + `.chart-fetching-note` / `.fetching-pill` indicators across dashboard filters, upgraded `.brand-sonner-toast` styling, stripped `«»` guillemets, and removed noisy toasts (per-item cart delete, login/demo entry, image upload success).

---

### 1.15 Launch Readiness: Review Consent, First-Party Dashboard Sessions & Browser Smokes (2026-12-08)
- Added `Feedback.allowPublicReview` (default `false`), a bilingual default-off consent checkbox, a server-side approval guard, and a public menu filter. Legacy approved feedback without recorded consent is hidden; follow-up names and phone numbers never appear in the public review response.
- Added the dashboard Vercel `/api` reverse proxy and switched production dashboard calls to same-origin `/api`. This removes the separate-site cookie dependency once deployed; the menu continues to use `VITE_API_URL` for public API calls.
- Added Playwright browser smoke tests for product → cart → order save → WhatsApp handoff and dashboard login/session reload in Edge and mobile WebKit. They use local mock responses and do not touch production data.
- Read-only production checks and remaining acceptance gates are recorded in `docs/launch-acceptance-2026-12-08.md`.

### 1.16 Authenticated Production R2 Smoke Procedure
- Sign in to the live dashboard with a role that can edit Products. Open **Products → Add product** and choose a disposable JPG, PNG, or WebP smaller than 8 MB. Do not save the product.
- In the browser Network panel, confirm `POST /api/dashboard/uploads/image?folder=products` returns `201` with `provider: "cloudflare-r2"`, a public `url`, and an object `key`. Open the URL to confirm the image loads.
- Click **إزالة** while the form is still open. Confirm `DELETE /api/dashboard/uploads/image` returns `200` with `deleted: true`. The UI clears the preview even if its fire-and-forget deletion request fails, so the Network response matters.
- Confirm the object `key` is absent from Cloudflare R2 bucket `waleed-menu-media`. The public URL alone is not reliable deletion proof because uploaded objects use a long immutable cache lifetime. Then close the form. Do not use Branding for this unsaved test: its logo uploader has removal disabled.
- This checks authenticated upload and unsaved-image deletion without publishing a test product. Saved-product automatic cleanup is a separate test for a disposable item in staging.

### 1.17 Dashboard Workflow Reorganization, Date Sorting, Orders Expand/Collapse & Delivery Timing Relocation (2026-12-09 / 2026-12-10)
- **Date Sorting on Products, Sections & Locations (`types.ts`, `resourceFilter.ts`, `resourceFilter.test.ts`, `ResourcesPage.tsx`, `demoSandbox.ts`):**
  - Added `newest` (**الأحدث إضافة**) and `oldest` (**الأقدم إضافة**) sort options using `createdAt` with automatic MongoDB `_id` timestamp fallback (`getResourceTimestamp`).
  - Displays subtle `أُضيف <date>` metadata in row subtitles when sorting by date and populates `createdAt` on demo-created/duplicated items.
- **Collapsible Workflow-Grouped Sidebar & Overview Shortcuts (`DashboardLayout.tsx`, `permissions.ts`, `OverviewPage.tsx`, `crud.css`):**
  - Reorganized navigation into 5 workflow dropdown groups (**العمليات اليومية**, **إدارة المنيو**, **العملاء والأداء**, **المتجر والنشر**, **الفريق والنظام**) with prominent gold dropdown trigger headers, smooth CSS grid-row collapse (`0fr -> 1fr`), indented inner border guide, tightened inner spacing, automatic hiding of empty permission groups, auto-opening of the active page's group, and a time-aware header greeting (`صباح الخير،` / `مساء الخير،`).
  - Disambiguated labels (**الفروع والمواعيد** and **واتساب والسوشيال**) and aligned `SECTION_DEFINITIONS` order in `permissions.ts` to match the sidebar 1-to-1.
  - Reordered `OverviewPage.tsx` Quick Actions by daily frequency (Orders → Add Product → Offers → QR → Branding) and made the 4 top KPI stat cards clickable shortcuts (`.stat-interactive`).
- **Orders Card «عرض المزيد / عرض أقل» (`OrdersPage.tsx`, `OrdersPage.test.tsx`, `crud.css`):**
  - Kept default order cards at a balanced height by previewing the first item (`COLLAPSED_ITEM_LIMIT = 1`) and showing a full-width **عرض المزيد (صنف إضافي واحد / N أصناف إضافية)** / **عرض أقل** toggle button on multi-item orders.
- **Delivery Timing Moved to «الفروع والمواعيد» (`DeliveryTimingCard.tsx`, `ResourcesPage.tsx`, `OrderingSettingsPage.tsx`, `dashboard-order.routes.ts`, `demoSandbox.ts`, `ordering-settings.test.ts`):**
  - Extracted the delivery/working-hours schedule, weekday selector, live status pill, preview, and custom bilingual closed-message editors into `dashboard-web/src/components/DeliveryTimingCard.tsx` and mounted it inside **«الفروع والمواعيد»** (`ResourcesPage.tsx` when `type === "locations"`).
  - Simplified `OrderingSettingsPage.tsx` to focus strictly on WhatsApp ordering number & social media links (**واتساب والسوشيال**).
  - Added `GET /api/dashboard/working-hours` and `PATCH /api/dashboard/working-hours` in `api-server/src/routes/dashboard-order.routes.ts` allowing either `locations` or `ordering_settings` permissions (`requireAnyPermission`), kept `/dashboard/ordering-settings` backward-compatible, mirrored `/dashboard/working-hours` in `demoSandbox.ts`, and added API coverage in `ordering-settings.test.ts`.

### 1.18 Standalone Offers, Notifications, Performance Health, Dashboard Dark Mode, URL Routing & Auto-Publish (2026-12-11)
- **Standalone Custom-Priced Offers & Offer-Category Product Filtering (`api-server/src/models.ts`, `offer-pricing.ts`, `dashboard-offer.routes.ts`, `public-order.routes.ts`, `dashboard.routes.ts`, `dashboard-web/src/pages/OffersPage.tsx`, `demoSandbox.ts`, `menu-web/src/cart.ts`, `OffersBanner.tsx`, `CartDrawer.tsx`, `types.ts`):**
  - Added `customPrice` and optional `originalPrice` on `Offer` so staff can create standalone offers with title, description, photo, and custom price without linking existing menu products (`items: []`), with full support in public menu slider, cart quantity stepper, reconciliation, and server-side WhatsApp checkout (tests in `api-server/tests/offers.test.ts` and `menu-web/src/cart.test.ts`).
  - Added 2-tab offer mode switcher (**عرض من منتجات المنيو** vs **عرض مستقل بسعر خاص**) in `OffersPage.tsx`, fetched categories (`["offers", "view"]` added to `categories` read permissions) to automatically exclude products from any «عروض / Offers» category from the offer product dropdown, and showed each product's category name `[القسم]`.
- **Feedback Public Consent Default (`menu-web/src/components/FeedbackSection.tsx`, `FeedbackSection.test.tsx`):**
  - Defaulted `allowPublicReview` checkbox to `true` (checked by default) and kept it always interactive (removed `disabled={!comment.trim()}`) so guests can freely uncheck it at any time if they prefer to keep their feedback private, while still keeping empty-comment submissions private (`allowPublicReview && Boolean(comment.trim())`), keeping follow-up name/phone strictly private, and keeping admin manual approval mandatory before publishing.
- **Dashboard Sidebar Notification Badges & Logout Confirmation (`api-server/src/routes/dashboard.routes.ts`, `dashboard-web/src/components/DashboardLayout.tsx`, `OrdersPage.tsx`, `demoSandbox.ts`, `crud.css`):**
  - Added lightweight permission-aware `GET /api/dashboard/notifications` polled every 30s (`pendingOrdersCount`, `latestOrderAt`, `totalFeedbackCount`, `latestFeedbackAt`), displaying pulsing red count pills on **الطلبات**, red unread dots on **آراء العملاء** (tracked via `localStorage["dashboard-seen-v1"]`), and red alert dots on collapsed parent dropdown groups.
  - Added `<ConfirmDialog>` confirmation modal (**تسجيل الخروج / تأكيد الخروج**) before calling `/auth/logout`.
- **Menu Performance Health Verdict (`dashboard-web/src/pages/AnalyticsPage.tsx`, `crud.css`):**
  - Added a **«تقييم أداء المنيو»** verdict card at the top of Analytics (reusing the existing Day / Week / Month / Year / Custom `PeriodFilter`) showing an overall plain-Arabic rating (**أداء ممتاز / أداء جيد / يحتاج تحسين / بيانات غير كافية بعد**), 4 funnel conversion rates, and a concrete improvement tip.
- **Full Dashboard Dark & Light Mode (`dashboard-web/src/main.tsx`, `DashboardLayout.tsx`, `BrandingPage.tsx`, `crud.css`):**
  - Added a header Sun/Moon toggle persisted in `localStorage["dashboard-theme"]` and hydrated before first paint (`html[data-theme="dark"]`).
  - Refined dark mode across every surface, semantic `.tone-*` variable, skeletons (`.skeleton-stat-card`, `.skeleton-panel`, `.skeleton-row`, `.dashboard-skeleton .skeleton`), `.brand-loader` splash screen, Offers inputs, Feedback comments, Delivery Times card/preview, Overview quick actions, Audit Logs rows/badges, Add/Edit Product modal (`.discount-calculation`, `.size-row`, `.form-error`), and Branding Live Preview (auto-synced with dashboard theme + built-in **فاتح / داكن** preview switch).
- **Dashboard URL Routing (`dashboard-web/src/routing.ts`, `App.tsx`, `app.test.ts`):**
  - Mapped every dashboard page to its own clean route (`/overview`, `/orders`, `/categories`, `/products`, `/offers`, `/feedback`, `/analytics`, `/branding`, `/locations`, `/ordering-settings`, `/qr`, `/staff`, `/roles`, `/audit-logs`, `/account`) via History API (`pushState`/`replaceState`/`popstate`) so refreshing or using Back/Forward opens the exact same page, preserves `?demo=1`, updates `document.title`, and redirects unauthorized paths cleanly (Vercel `/(.*) -> /index.html` already configured).
- **Instant Auto-Publishing (Manual Publish Button Removed) (`api-server/src/menu-cache.ts`, `dashboard-order.routes.ts`, `dashboard-web/src/pages/OverviewPage.tsx`, `permissions.ts`, `crud.css`):**
  - Updated `bumpMenuCacheVersion` to refresh `status: "published"` and `publishedAt: new Date()` alongside incrementing `cacheVersion` and invalidating memory cache on every write, and added `bumpMenuCacheVersion` to `PATCH /orders/:id/status` for immediate smart-badge updates.
  - Removed the manual «نشر التغييرات» button from `OverviewPage.tsx`, replacing it with a calm green **«التحديثات تُنشر تلقائيًا»** live pill badge and updating the `overview` permission label to **«نظرة عامة»**.

### 1.19 Orders Dark Mode Fix, Unit + Total Pricing, Page-Specific Skeletons, Menu Overlay Routes, Scroll Reveal Polish & Mobile Offer Stability (2026-12-14)
- **Orders Page Dark Mode Contrast (`dashboard-web/src/crud.css`):**
  - Added dark-mode color rules for `.order-item-title-line b`, `.order-item-price strong` (`#edf6f4`), and `.order-item-price del` (`#8ca8a3`) so product names and prices inside order tickets remain legible in dark mode.
- **Unit Price + Quantity Total Breakdown (`menu-web/src/cart.ts`, `ProductModal.tsx`, `CartDrawer.tsx`, `styles.css`):**
  - Exported `lineUnitPrice` in `cart.ts` and displayed both the per-piece/per-kg unit price (including base + selected options delta and discounted `oldPrice` where applicable) AND the quantity total in `ProductModal` and every regular/offer line inside `CartDrawer`.
- **Page-Specific Skeletons & Immediate Static Chrome (`dashboard-web/src/components/PageTitle.tsx`, `App.tsx`, `crud.css`, all dashboard pages; `menu-web/src/components/MenuSkeleton.tsx`):**
  - Replaced the generic dashboard `<Skeleton />` with 12 shape-accurate variants (`overview`, `table`, `orders`, `analytics`, `feedback`, `branding`, `settings`, `offers`, `staff`, `roles`, `audit`, `qr`) wired into each page and route `<Suspense>` fallback.
  - Kept non-API static UI live while API requests load (e.g., `OverviewPage` title, stat card icons/labels, chart headers + period tabs, welcome banner, and quick actions; `BrandingPage` title; `ResourcesPage` table header with 4-column native skeleton rows; `QrPage` headings).
  - Upgraded `MenuSkeleton.tsx` so non-API menu chrome renders live immediately (sticky header with local `/logo.png` and working theme/language toggles, full Hero copy from `copy.ts`, sidebar label, working grid/list toggle, search bar shell, static filter chips, and local Cart FAB), skeletoning only API-fetched fields.
- **Route-Backed Product Modal (`/product/:slug`) & Cart Drawer (`/cart`) with Clear Cart Confirmation (`menu-web/src/utils.ts`, `seo.ts`, `App.tsx`, `ProductModal.tsx`, `CartDrawer.tsx`, `Header.tsx`, `styles.css`):**
  - Added `parseMenuRoute`, `buildMenuPath`, `buildCartPath`, and `buildProductPath` while protecting reserved segments (`product`, `cart`) from `getTenantSlug()` and preserving backward compatibility for legacy `?product=<slug>` links.
  - Mounted the main Menu continuously behind the original `ProductModal` (`/product/:slug`) and `CartDrawer` (`/cart`) overlays backed by `history.pushState` / `popstate`, so the browser/phone Back button cleanly navigates through in-app history (`Menu → Cart → Product → Back → Cart → Back → Menu`) without exiting the site or losing scroll position.
  - Added a `تفريغ` / `Clear` button in the Cart Drawer header that opens a confirmation dialog (`تفريغ السلة؟` / `Clear your cart?`) with Cancel/Confirm buttons and `Escape`/backdrop dismissal before clearing.
- **Refined View-Triggered Scroll Animations (`menu-web/src/components/ScrollReveal.tsx`, `ProductCard.tsx`, `styles.css`):**
  - Tuned `IntersectionObserver` triggers (`threshold: 0.14`, `rootMargin: "0px 0px -56px 0px"` on `ScrollReveal`; `0.12` / `-44px` on `ProductCard`) and smooth `cubic-bezier(.22, 1, .36, 1)` deceleration (`0.78s–0.86s` duration, `75ms` card cascade stagger) while respecting `prefers-reduced-motion`.
- **Fixed Mobile Offers Banner Height Jump on Scroll (`menu-web/src/styles.css`):**
  - Replaced dynamic viewport height `24dvh` on `.offer-slide.has-photo .offer-art` with stable viewport-width-based `clamp(176px, 48vw, 212px)` (and stabilized `.modal-art.has-photo` from `44dvh` to `clamp(250px, 68vw, 360px)`) so mobile browser address-bar collapse/expand no longer shifts banner height mid-scroll.

### 1.20 Required Cart Customer Info, Post-Checkout Cart Clearing, Mobile Modal Drag Handle, Performance Optimizations & Handoff Skill (2026-12-14)
- **Required Customer Info in Cart & Post-Order Cart Clearing (`menu-web/src/cart.ts`, `CartDrawer.tsx`, `styles.css`, `cart.test.ts`, `CartDrawer.test.tsx`, `e2e/launch-smoke.spec.ts`):**
  - Added `validateCustomerInfo` and `isCustomerInfoComplete` in `cart.ts` requiring customer name, a valid phone number (7+ digits, supporting ASCII and Arabic-Indic numerals `٠-٩`), and delivery address when `orderType === "delivery"` (pickup requires name + phone only).
  - Updated `CartDrawer.tsx` to replace the `(optional)` label with a live **Required / Complete** (`مطلوب` / `مكتمل`) badge, auto-expand customer details when incomplete, add `required` / `aria-required` / `aria-invalid` attributes and inline field error messages, and block checkout while focusing the first missing input if incomplete.
  - Added `clearCheckoutAttempt()` in `cart.ts` and updated `CartDrawer.tsx` checkout flow so after a successful `POST /orders` response, `writeCart([])`, `clearCheckoutAttempt()`, and `onChange([])` run synchronously before `window.location.assign(result.whatsappUrl)` — emptying the cart for the next visit while preserving saved customer info (`waleed-menu-customer-v1`) and ensuring future identical orders get a fresh `attemptId`.
- **Mobile Transparent Drag-to-Close Handle Bar on Product Modal (`menu-web/src/components/ProductModal.tsx`, `ProductModal.test.tsx`, `styles.css`):**
  - Added a sticky mobile-only (`@media (max-width: 720px)`) horizontal drag handle (`.modal-drag-handle` + `.modal-drag-pill`) at the top of `ProductModal` (modal mode only; omitted in `asPage` mode).
  - Positioned with `background: transparent` and `margin-bottom: -32px` so the translucent pill (`rgba(255, 255, 255, 0.55)` with soft shadow) floats directly over the top of the product photo while keeping `.modal-top-actions` above it (`z-index: 7`) and preserving non-overlapping styling for `.modal-no-image`.
  - Implemented 60fps pointer-capture drag tracking (`touch-action: none`, `overscroll-behavior: contain`) with backdrop dimming, velocity/distance dismiss threshold (`>= min(120px, 25% height)` or fast downward flick), smooth off-screen close animation, and spring snap-back.
- **Full-Stack Performance Optimizations (`menu-web`, `dashboard-web`, `api-server`):**
  - **Public Menu (`menu-web/src/App.tsx`, `ProductCard.tsx`, `ScrollReveal.tsx`, `main.tsx`, `styles.css`):** Removed `filter: blur(3px)` from `@keyframes product-reveal`, removed per-card `backdrop-filter: blur(6px)` on `.product-fav-btn`, disabled heavy `backdrop-filter` rules on mobile (`<= 720px`), removed the infinite `hero-logo-float` loop, and added `content-visibility: auto` on `.product-card`. Replaced per-card/per-section `IntersectionObserver` instances with shared module-level observers, wrapped `ProductCard` in `React.memo` with stable `useCallback` handlers, deferred search via `useDeferredValue`, replaced idle 30s `clockTick` full-app re-renders with a working-hours signature check, removed forced `.product-grid` remount `key`, deferred `localStorage` menu cache writes via `requestIdleCallback`, and configured `QueryClient` defaults.
  - **Admin Dashboard (`dashboard-web/src/main.tsx`, `DashboardLayout.tsx`, `ResourcesPage.tsx`, `OrdersPage.tsx`, `OverviewPage.tsx`, `AnalyticsPage.tsx`, `styles.css`):** Configured global `QueryClient` defaults (`staleTime: 60_000`, `gcTime: 10m`, `refetchOnWindowFocus: false`, `retry: 1`), changed notification/order polling to `60_000` with `refetchIntervalInBackground: false`, added `useDeferredValue` search and incremental `"عرض المزيد"` rendering (40 resources / 30 orders per batch), memoized Overview chart series and disabled Recharts replay animations (`isAnimationActive={false}`), and added `content-visibility: auto` on table rows & order cards plus mobile `backdrop-filter: none`.
  - **API Server (`api-server/src/app.ts`, `menu-cache.ts`, `public.routes.ts`, `dashboard-insights.routes.ts`):** Pre-compressed the version-keyed cached menu payload with `node:zlib` `gzipSync` once per version for fast gzipped `/menu` responses (preserving `Cache-Control: public, max-age=0, must-revalidate` + `ETag`/`304`), added built-in `zlib` gzip compression middleware for JSON responses >= 1 KB, and added lean MongoDB field projections on `AnalyticsBucket`, `Order`, and `Product` queries in `/api/dashboard/analytics`.
- **Workspace Handoff Skill (`.agents/skills/handoff-commit-push/SKILL.md`):**
  - Added a reusable workspace skill instructing future agents to update `docs/antigravity-final-handoff.md`, create a detailed conventional commit, and push without running test or build commands.

### 1.21 PWA Shift Fixes, Full Header Title, Card Animation & Heart Isolation, Grouped WhatsApp Offers, Unified Offer Cart UX, Auto-Scheduled Offers & Limited-Time Urgency Badge (2026-12-15)
- **PWA Loading Stability & Zero-Shift Splash Dismissal (`menu-web/index.html`, `dashboard-web/index.html`, `menu-web/src/App.tsx`, `dashboard-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Added inline `html, body { margin: 0; padding: 0; }` + `scrollbar-gutter: stable`, switched `apple-mobile-web-app-status-bar-style` to `default`, and added pure-CSS `:has(#pwa-splash:not(.is-hidden))` scroll locking + `contain: strict` / `height: 100dvh` on `#pwa-splash`.
  - Preloaded `OffersBanner` (when offers exist) and waited two `requestAnimationFrame`s before dismissing `#pwa-splash`, disabled initial hero/logo shift animations in `html.pwa-standalone`, and avoided rendering `BrandLoader` behind `#pwa-splash` in `dashboard-web`.
- **Full Cafe Name in Header (`menu-web/src/styles.css`):**
  - Fixed `.header-actions` taking `flex: 1 1 0` (50% of mobile header width) in the normal open state by switching `.brand-group` to `flex: 1 1 auto` and `.header-actions` to `flex: 0 0 auto` (restricting balanced `flex: 1 1 0` strictly to desktop `>= 721px` when `.has-closed-status` is active).
- **Effortless Card Scroll Animation & Heart Button Isolation (`menu-web/src/components/ProductCard.tsx`, `styles.css`):**
  - Replaced heavy delayed scale reveal with a clean bottom-to-top `@keyframes card-rise-in` (`translateY(22px) -> 0`, `0.46s`, `threshold: 0.02`, subtle 3-item row cadence) with zero hover-off lag.
  - Scoped `.product-card` hover effects to `@media (hover: hover) and (pointer: fine)` and excluded `.product-fav-btn`, `.card-quick-add`, and `.card-qty-stepper` via `:not(:has(...))` on both `:hover` and `:active`, adding a crisp standalone `fav-heart-pop` micro-animation on the heart icon.
- **Grouped Offers in WhatsApp Checkout Messages (`api-server/src/order-pricing.ts`, `routes/public-order.routes.ts`, `tests/offers.test.ts`):**
  - Grouped all `OrderItemSnapshot` items sharing an `offerId` into a single numbered WhatsApp entry (`*1) عرض: <title>*`, with `(× N)` for scaled bundles via `offerQuantity`), displaying total offer price/discount at the top and listing sub-products underneath under `محتويات العرض:` (deduplicating shared offer notes and supporting standalone custom-priced offers).
- **Unified Offer Add-to-Cart Behavior & Limited-Time Urgency Badge (`menu-web/src/App.tsx`, `components/OffersBanner.tsx`, `OffersBanner.test.tsx`, `styles.css`):**
  - Removed forced `openCart()` on `chooseOffer` and matched `addToCart` toast behavior (`id: "cart-action"` with **عرض السلة / View cart** action), plus added an inline `- qty +` `.offer-qty-stepper` directly on offer slides once added.
  - Added a styled warm-gold **لفترة محدودة / Limited time** badge (`.offer-limited-badge`) to `OffersBanner` with a live 60s-refreshed remaining countdown (`ينتهي خلال ...` / `متبقي ...` / `Ends in ...` / `days left`) whenever `validTo` is set.
- **Auto-Activation on Offer Schedule Edits & Transition-Aware Menu Cache (`dashboard-web/src/pages/OffersPage.tsx`, `styles.css`, `api-server/src/routes/dashboard-offer.routes.ts`, `menu-cache.ts`, `routes/public.routes.ts`, `tests/offers.test.ts`):**
  - Automatically checks `active = true` in `OffersPage.tsx` whenever `validFrom` or `validTo` is changed (with a live scheduling hint) and auto-activates previously disabled offers in `PATCH /api/dashboard/offers/:id` when schedule dates are updated without explicitly passing `active: false`.
  - Updated `menu-cache.ts` (`expiresAt` / `maxAgeMs`) and `public.routes.ts` (`nextOfferTransitionDelayMs`) so cached `/menu` entries expire exactly at the earliest upcoming `validFrom` / `validTo` transition, ensuring scheduled offers go live immediately on time.

### 1.22 PWA Zero-Shift Polish, Independent Editable Extra Quantities, Category Explorer & Subcategories, Delivery Fee Settings, Floating Cart Bar, Overhanging Offer Promo Badge & Upgraded WhatsApp Receipt (2026-12-19)
- **Zero-Shift PWA Splash Dismissal (`menu-web/index.html`, `main.tsx`, `App.tsx`, `CategorySidebar.tsx`, `OffersBanner.tsx`, `styles.css`):**
  - Replaced `CategorySidebar`'s `scrollIntoView` (which vertically scrolled the window on mobile mount) with a horizontal-only `list.scrollTo(...)` that skips initial mount.
  - Derived `activeCategoryId` synchronously during render, applied `html.pwa-standalone` and `data-theme` synchronously in `main.tsx`, removed `html` `overflow: hidden` toggling during splash, awaited `document.fonts.ready` + fresh data (bounded) + `OffersBanner` `onReady` mount before dismissing `#pwa-splash`, and disabled standalone post-splash entrance animations.
- **Independent Editable Extra Quantities (`api-server/src/models.ts`, `order-pricing.ts`, `offer-pricing.ts`, `public-order.routes.ts`, `menu-web/src/cart.ts`, `ProductModal.tsx`, `CartDrawer.tsx`, `dashboard-web/src/pages/OrdersPage.tsx`):**
  - Added optional `choiceQuantities?: Record<string, number>` (`1–99`) on multi-choice extras with server-side validation and `kind: "extra"` snapshots.
  - Decoupled extra pricing from product quantity: `lineTotal = (basePrice + variantDelta) × productQty + Σ(extraPrice × extraQty)` (fixing `kg` products and matching customer expectations).
  - Added direct numeric + `−/+` extra quantity controls in `ProductModal.tsx` and inline editable extra steppers + **تعديل / إضافة إضافات** editor directly inside `CartDrawer.tsx`.
- **Floating Cart Bar, True Item Count & Decluttered Cart Drawer (`menu-web/src/cart.ts`, `App.tsx`, `CartDrawer.tsx`, `styles.css`):**
  - Added `cartItemCount()` summing whole piece/offer quantities (and counting `kg` lines as `1`) for the crisp red-orange `.cart-fab-badge` and Cart Drawer header count.
  - Upgraded `.cart-fab` into a floating bar with count badge + **عرض السلة** + live EGP total; decluttered `CartDrawer` by collapsing empty per-item notes behind `+ إضافة ملاحظة`, tightening pricing to a single compact row, and streamlining the footer.
- **Live "Delivery Open Now" Pill, Delivery Fee Settings, General Order Note & Upgraded WhatsApp Receipt (`api-server/src/working-hours.ts`, `dashboard-order.routes.ts`, `public.routes.ts`, `public-order.routes.ts`, `order-pricing.ts`, `dashboard-web/src/components/DeliveryTimingCard.tsx`, `OrdersPage.tsx`, `menu-web/src/workingHours.ts`, `ClosedFloatingBadge.tsx`, `Header.tsx`, `CartDrawer.tsx`):**
  - Added live emerald **التوصيل متاح الآن · حتى ...** / **Delivery open now · until ...** pill in the sticky header when delivery hours are enabled and open.
  - Added `Tenant.deliverySettings` (`by_area`, `fixed`, `free` + optional bilingual note) configurable in **الفروع والمواعيد** (`DeliveryTimingCard.tsx`) and `Order.deliveryFee` + `Order.orderNote` (general order note, zero delivery fee on branch pickup).
  - Redesigned `buildWhatsappMessage` and `buildWhatsappUrl` (`api-server/src/order-pricing.ts`) into a warm, emoji-rich Egyptian Arabic branded receipt for **حلواني وليد الطنطاوي** (always Arabic regardless of menu locale, never claiming order confirmation/receipt): branded opening/closing, `1️⃣`–`🔟` numbering with `*(11)*` fallback for larger orders, distinct icons for pieces (`🍽️`), kg weights (`⚖️`), variants (`🔸`), independent extras (`➕`/`▫️`), notes (`📝`), discounts (`🏷️`), and grouped/scaled/standalone promotional offers (`🎁`/`📦`), empty fields automatically omitted, and financial summary adapted for `fixed`, `free`, `by_area`, and `pickup`.
  - Fixed the Windows WhatsApp Desktop broken-emoji (`\uFFFD`) root cause by switching `buildWhatsappUrl` from `https://wa.me/...` (whose HTTP 302 redirect mangled 4-byte UTF-8 emojis on Windows Desktop) to the direct `https://api.whatsapp.com/send?phone=...&text=...` endpoint with proper `encodeURIComponent` UTF-8 encoding.
- **Curated "All Menu" Showcase, Subcategories, Drag-to-Close Category Explorer, Per-Product WhatsApp Inquiry & Overhanging Offer Promo Badge (`dashboard-web/src/components/CreateResourceModal.tsx`, `menu-web/src/productSearch.ts`, `CategorySidebar.tsx`, `ProductModal.tsx`, `OffersBanner.tsx`, `App.tsx`, `styles.css`):**
  - Exposed category `parentId` in the dashboard modal and added **كل الأصناف / All Menu** showcase (native `.product-grid` + **عرض باقي القسم** button) plus segmented subcategory tabs with live counts.
  - Added a pinned mobile **الأقسام / Browse** trigger opening a visual 2-column Category Explorer bottom sheet with 60fps pointer-capture drag-to-close handle, product thumbnails, counts, and nested subcategory chips.
  - Added a subtle boutique **اسألنا / Ask us** WhatsApp inquiry strip in `ProductModal.tsx` prefilled with product name, selected options, and link.
  - Replaced duplicate offer badges/countdowns with a single overhanging top-right crimson-and-gold promo speech-bubble badge (`.offer-promo-badge`: gold `لفترة محدودة` tab + red `وفر 15%` bubble), enlarged offer photo proportions (`~56%` desktop, `clamp(220px, 58vw, 268px)` mobile), removed leftover RTL desktop `padding-right` on `.offer-copy` so text sits cleanly flush without a wide right gap, and increased `.offer-slide-frame` top padding so the rotated gold tab is never clipped.

### 1.23 Mobile Logo in the First Menu Banner (2026-12-20)

- In `menu-web/src/styles.css`, the first banner below the navbar keeps its logo visible at widths of 720px and below. The logo scales from 76px to 150px with a square aspect ratio and a tighter decorative ring.
- Added spacing between the logo and banner copy through 980px. At widths of 520px and below, the title scales down and both the title and description wrap into more balanced lines.
- The loaded menu in `menu-web/src/components/Header.tsx` and the loading view in `menu-web/src/components/MenuSkeleton.tsx` share these styles.

### 1.24 Desktop Product Modal Fit, Products-Only Cart Scrolling, Customer Validation, Google Maps Branches, Unified Card Pills, Soft Shadows, Skeleton Width Fix & Offer Choice Pills (2026-12-20)

- **Desktop / Laptop Product Modal Layout (`menu-web/src/styles.css`):**
  - Bounded `.modal` to `height: min(88dvh, 700px)` with `grid-template-rows: minmax(0, 1fr)` so `.modal-art` stays locked inside the modal (keeping the photo framed and the `عرض كاملة` zoom button always visible) and `.modal-body` scrolls cleanly with `.product-action-bar` (`أضف إلى السلة`) pinned at the bottom via `position: sticky; bottom: 0; margin-top: auto`.
- **Cart Drawer Products-Only Scrolling, Hidden Scrollbars & Responsive Footer (`menu-web/src/components/CartDrawer.tsx`, `menu-web/src/styles.css`):**
  - Wrapped cart items/warnings in `.cart-drawer-scroll` inside a locked `100dvh` flex column so the header (`.cart-head`) and bottom actions footer (`.cart-foot`) stay fixed while only products scroll.
  - Hid visible browser scrollbars on `.cart-drawer`, `.cart-drawer-scroll`, `.cart-page-scroll`, `.cart-lines`, and `.modal .modal-body` while keeping smooth wheel/touch scrolling.
  - Slimmed the cart header on mobile (`<= 720px`), compacted the bottom actions footer on desktop, and preserved the roomier tap-friendly footer spacing on mobile (`<= 720px`).
- **Strict Customer Order Validation (`menu-web/src/cart.ts`, `menu-web/src/components/CartDrawer.tsx`, `menu-web/src/cart.test.ts`, `api-server/src/routes/public-order.routes.ts`, `api-server/tests/orders.test.ts`):**
  - Added matching frontend and backend validation (`isValidCustomerPhone`, `validateCustomerInfo`, `assertValidCustomerInfo`): requires letters-only names (`>= 2` letters), valid Egyptian mobile/landline or international phone numbers (normalizing Arabic-Indic digits and rejecting fake repeated trailing digits), and clear delivery addresses (`>= 6` chars with real letters; skipped for branch pickup), plus `autoComplete` attributes and focused inline error feedback in `CartDrawer`.
- **Google Maps Branch Locations (`menu-web/src/components/Locations.tsx`, `Locations.test.tsx`, `menu-web/src/types.ts`, `menu-web/src/styles.css`, `dashboard-web/src/components/CreateResourceModal.tsx`, `ResourcesPage.tsx`, `types.ts`, `api-server/src/audit.ts`):**
  - Exposed the optional Google Maps link field (`mapUrl`) with `http(s)://` validation in the dashboard **الفروع والمواعيد** modal, displayed a `خرائط جوجل ↗` shortcut in the locations table, and tracked `mapUrl` in `api-server/src/audit.ts`.
  - Upgraded public branch cards in `Locations.tsx` with a dedicated **الموقع على خرائط جوجل / Open in Google Maps** action button (using `location.mapUrl` when configured and automatically falling back to a Google Maps search URL from branch label + address).
- **Unified Product Card Action Pills, Showcase Spacing, Soft Shadows & Skeleton Width Fix (`menu-web/src/components/ProductCard.tsx`, `ProductCard.test.tsx`, `menu-web/src/styles.css`):**
  - Replaced the cryptic `↖` arrow circle on customizable products with a matching **اختر / Select** pill (`.card-choose-pill` with `SlidersHorizontal` icon) alongside **+ أضف / + Add** so users immediately distinguish instant-add vs configurable items.
  - Increased spacing and added subtle dividers between `.showcase-section` blocks in the "All Menu" 4-product showcase view.
  - Softened `--shadow` tokens and shortened oversized `box-shadow` / `drop-shadow` rules across the public menu for a cleaner, lighter look.
  - Locked `.skeleton-main`, `.skeleton-layout`, `.skeleton-sidebar`, `.skeleton-content`, and `.skeleton-card` to `grid-template-columns: minmax(0, 1fr)` and `min-width: 0; max-width: 100%` (matching mobile `1.25 / 1` art ratio and hidden description line) to eliminate horizontal/vertical skeleton shift on load.
- **Refined Offer Option Radio & Checkbox Pills (`dashboard-web/src/pages/OffersPage.tsx`, `dashboard-web/src/crud.css`):**
  - Replaced raw browser radio/checkbox inputs in the offer item editor with `ProductModal`-style `.offer-choice-pill` cards featuring custom circular radio / rounded-square checkbox check indicators, clean active states, optional `+price` tags, and light/dark theme styling.

### 1.25 Arabic-Only Customer Name & Symbol-Free Delivery Address Validation (2026-12-20)

- **Customer Name & Address Rules (`menu-web/src/cart.ts`, `menu-web/src/components/CartDrawer.tsx`, `api-server/src/routes/public-order.routes.ts`):**
  - Restricted customer `name` to Arabic letters and spaces only (rejecting Latin letters, digits, and symbols), with a minimum of 2 Arabic letters and maximum of 40 characters (`maxLength={40}` in `CartDrawer.tsx`).
  - Restricted delivery `address` to Arabic text without symbols (rejecting Latin letters and punctuation/symbols while permitting digits `0–9` / `٠–٩` for building/floor numbers), requiring at least 6 characters / 4 Arabic letters and capping length at 180 characters (`maxLength={180}` in `CartDrawer.tsx`).
- **Validation Tests (`menu-web/src/cart.test.ts`, `api-server/tests/orders.test.ts`):**
  - Added unit and API tests covering English names, numeric names, overly long names (`> 40` chars), English addresses, symbol-containing addresses, and valid Arabic names/addresses with building/floor numbers.

### 1.26 Category Explorer Small-Screen Active Highlight & Arabic Wrapping Fix (2026-12-20)

- **Category Explorer Cards (`menu-web/src/components/CategorySidebar.tsx`, `menu-web/src/styles.css`):**
  - Removed the inline checkmark circle from `.category-explorer-card-main` (keeping `aria-pressed`) so active category cards don't squeeze titles on narrow phones, and highlighted `.category-explorer-card.is-active` with a full brand teal gradient fill (with gold accent border in dark mode).
  - Replaced `overflow-wrap: anywhere` with `overflow-wrap: break-word; word-break: normal` on `.category-explorer-card-info strong` and tuned compact `<= 390px` thumbnail/gap sizing so Arabic category names never split mid-word.

### 1.27 Customizable Navbar & Hero Header Branding, Independent Header Logo & Dynamic Favicon (2026-12-21)

- **API Schema, Defaults, R2 Cleanup & Audit (`api-server/src/models.ts`, `branding-defaults.ts`, `routes/dashboard.routes.ts`, `media-cleanup.ts`, `audit.ts`, `tests/roles-and-branding.test.ts`):**
  - Added `Branding.hero` (`eyebrow`, `title`, `description` as bilingual `LocalizedText`, plus optional `logo` string defaulting to `""` to inherit the main navbar `logo`).
  - Added `heroUpdateSchema` validation in `PATCH /api/dashboard/branding`, wired `buildDefaultBranding` defaults, extended `cleanupUnusedTenantImage` (`$or: [{ logo }, { "hero.logo" }]`) and `PATCH /branding` cleanup to remove replaced unused `hero.logo` R2 objects, tracked `hero` in `ENTITY_AUDIT_FIELDS.branding`, and extended `roles-and-branding.test.ts`.
- **Dashboard Identity Editor, Live Preview & Sidebar Sync (`dashboard-web/src/pages/BrandingPage.tsx`, `identity.css`, `components/DashboardLayout.tsx`, `auditFormat.ts`, `demo/demoSandbox.ts`):**
  - Reorganized `BrandingPage.tsx` with clear **الشريط العلوي (Navbar)** (business name, slogan, navbar logo) and **الترويسة الرئيسية (Header Banner)** sections (optional independent hero logo with remove-to-inherit fallback, bilingual small eyebrow text, hero title, and hero description).
  - Upgraded the Live Preview panel (`.identity-nav-preview`, `.identity-hero-preview`) to preview the Navbar, Hero Banner (including independent hero logo), product card, and Footer live in light and dark modes.
  - Synced the `DashboardLayout.tsx` sidebar brand logo and Arabic business name with `["branding"]` when the user has `branding` view permission, added plain-Arabic `hero` audit log formatting in `auditFormat.ts`, and mirrored `hero` branding in `demoSandbox.ts`.
- **Public Menu Header & Dynamic Favicon (`menu-web/src/types.ts`, `components/Header.tsx`, `seo.ts`):**
  - Updated `Header.tsx` to render `branding.hero.eyebrow`, `branding.hero.title`, `branding.hero.description` (with bilingual `copy.ts` fallbacks) and `branding.hero.logo || branding.logo || "/logo.png"` independently from the top navbar logo.
  - Updated `applyDynamicSeo` in `menu-web/src/seo.ts` to sync browser `<link rel="icon">` / `apple-touch-icon` to `branding.logo` and use `branding.hero.description` as a structured-data description fallback.

### 1.28 24-Hour Dashboard Sessions, Instant 401 Login Redirect & Blank-Screen Recovery (2026-12-21)

- **24-Hour Session Lifetime (`api-server/src/routes/auth.routes.ts`):**
  - Extended `issueSessionCookie` JWT `expiresIn` and `menu_session` cookie `maxAge` from `8h` to `24h`.
- **Global `401` Session Expiry Handling (`dashboard-web/src/api/client.ts`, `dashboard-web/src/App.tsx`):**
  - Added `subscribeUnauthorized` / `notifyUnauthorized` in `client.ts` triggered on any HTTP `401` response from `apiRequest` (excluding `/auth/login`) or `uploadImageFile`.
  - Wired `App.tsx` to cancel in-flight queries, clear cached dashboard queries (`["me"]` set to `null`), display a deduplicated Arabic expiry toast (`"انتهت جلستك، يرجى تسجيل الدخول مرة أخرى."`, only when an active session was present), and switch immediately to `LoginPage` without requiring a manual reload.
  - Enabled `refetchOnWindowFocus: true` (`staleTime: 60_000`) on the `["me"]` session query so returning to an idle browser tab or PWA detects expired sessions immediately.
- **Blank-Screen Prevention (`dashboard-web/src/components/DashboardErrorBoundary.tsx`, `dashboard-web/src/App.tsx`, `dashboard-web/src/pages/QrPage.tsx`):**
  - Added `DashboardErrorBoundary` around the dashboard `<Suspense>` route outlet (auto-resetting on page navigation) with a reload fallback instead of a blank screen on unexpected render or chunk-load failures.
  - Tracked PWA splash dismissal state in `App.tsx` so `BrandLoader` renders if `#pwa-splash` dismisses before `session` resolves, and added an error/retry fallback to `QrPage.tsx`.

### 1.29 Optimistic Concurrency Control (`409 Conflict`), Sticky Upload Badge Fix & Production Deployment Guide (2026-12-21)

- **API Optimistic Concurrency Control (`api-server/src/concurrency.ts`, `routes/dashboard.routes.ts`, `routes/dashboard-offer.routes.ts`, `routes/dashboard-order.routes.ts`, `offer-pricing.ts`, `tests/concurrency.test.ts`):**
  - Added shared `concurrency.ts` (`expectedUpdatedAtSchema`, `isStaleUpdate`, `parseExpectedUpdatedAt`, `CONFLICT_STALE_UPDATE`) returning HTTP `409 Conflict` whenever another employee modifies a record between load and save, enforced both pre-write and atomically in `findOneAndUpdate` filters across Branding, Categories, Products, Locations, Offers (`PATCH /offers/:id` & `/offers/:id/status`), Ordering Settings, Working Hours/Delivery Settings, and Order status updates.
  - Exposed `updatedAt` ISO timestamps (when present) on serialized offers, orders, ordering settings, and working hours without breaking legacy mock expectations, and added 3 API concurrency tests in `api-server/tests/concurrency.test.ts`.
- **Dashboard Conflict UX & Image Upload Badge Reset (`dashboard-web/src/api/client.ts`, `api/errors.ts`, `types.ts`, `components/ImageUploadField.tsx`, `CreateResourceModal.tsx`, `DeliveryTimingCard.tsx`, `pages/OffersPage.tsx`, `BrandingPage.tsx`, `OrdersPage.tsx`, `OrderingSettingsPage.tsx`):**
  - Added typed `ApiError` (`status`, `code`, `latest`) in `client.ts` plus Arabic `CONFLICT_STALE_UPDATE` translation and `isConflictError` helper in `errors.ts`.
  - Wired `expectedUpdatedAt` across all dashboard edit flows, auto-invalidating affected queries on `409 Conflict` and displaying one-click reload buttons (`تحميل أحدث نسخة` / `تحديث البيانات وإغلاق`) so stale edits never silently overwrite a teammate's changes.
  - Fixed the sticky `"تم رفع الصورة بنجاح"` upload badge in `ImageUploadField.tsx` by resetting `justUploaded` and `lastSessionUploadRef` whenever `value` clears/changes externally or via `resetSignal` (wired into `OffersPage.tsx` on submit/edit/cancel and `BrandingPage.tsx` on save).
- **Production Deployment Guide (`docs/production-deployment-guide.md`):**
  - Documented the 1,000–2,000 EGP/year production deployment options, Cloudflare R2 permanent free tier + `media.<yourdomain>` custom domain recommendation, Deno Deploy's ~April 2027 shutdown and Node.js 22 migration path, Vercel Hobby vs. Cloudflare Pages/Workers Static Assets commercial terms, and launch checklist.

### 1.30 UI/UX Audit Elevation, Artisanal Patisserie Design Polish & Navigation/CTA Disambiguation (2026-12-24)

- **Menu Accessibility, Contrast, Typography & Touch Targets (`menu-web/index.html`, `menu-web/src/copy.ts`, `menu-web/src/styles.css`, `menu-web/src/components/Header.tsx`, `MenuSkeleton.tsx`, `Footer.tsx`, `App.tsx`):**
  - Upgraded Light-mode contrast tokens (`--subtle`, `--muted`, `.brand-copy p`) to clear WCAG AA 4.5:1+, added `font-variant-numeric: tabular-nums` across prices and counts, `text-wrap: balance`/`pretty`, typographic ellipses (`…`), `touch-action: manipulation`, and `@media (pointer: fine)` overscroll handling.
  - Enlarged mobile touch targets across the header (`42×42px`), grid/list toggles (`38×38px`), filter chips (`38px`), product card actions (`36–38px`), cart drawer actions (`36–40px`), and offer/review controls (`38–40px`), and equalized card heights when inline quantity steppers are active.
  - Added a skip-to-menu link (`a.skip-link[href="#menu-main"]`), mobile icon-only language `aria-label` in `Header.tsx` and `MenuSkeleton.tsx`, explicit `"مسح البحث"`/`"Clear search"` clear-search label, `aria-hidden="true"` on decorative icons, `:focus-visible` focus rings (replacing bare `:focus { outline: none }`), explicit transition properties (removing `transition: all`), and `overscroll-behavior: contain` on scrollable sheets and modals.
- **Broken-Image Fallbacks, Edge States, Spinners & Autoplay Controls (`menu-web/src/components/SmartImage.tsx`, `ProductCard.tsx`, `ProductModal.tsx`, `CartDrawer.tsx`, `CategorySidebar.tsx`, `OffersBanner.tsx`, `FeedbackSection.tsx`, `App.tsx`):**
  - Added reusable `SmartImage.tsx` with `onError` graceful fallback and intrinsic `width`/`height` dimensions across cards, modals, cart thumbnails, offers, and category explorer cards so failed external images (e.g. HTTP 403) degrade cleanly to branded placeholders.
  - Upgraded the Cart drawer empty state (illustrated icon + browse CTA), menu fetch error card (retry CTA + clear next-step copy), and contextual empty-search state quoting the active search term; added tactile `:active` press states and inline loading spinners on Checkout and Feedback submit buttons.
  - Added accessible Pause/Play toggle buttons to `OffersBanner.tsx` (Swiper autoplay) and `FeedbackSection.tsx` (guest reviews marquee), with unit tests added in `OffersBanner.test.tsx` and `FeedbackSection.test.tsx`.
- **Floating HUD, Sticky Header, Scroll Cues & URL State Sync (`menu-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Anchored Desktop `.cart-fab` and `.scroll-to-top` to the content side (`inset-inline-end`) in both RTL and LTR so they never overlap the sticky sidebar, and turned the expanded mobile Cart FAB into a centered bottom dock with `.location-fab` and `.scroll-to-top` cleanly lifted above it.
  - Solidified the scrolled sticky header, added RTL/LTR directional edge-fade masks on mobile horizontal strips, and synced category, subcategory, search, filters, and sort state into URL query parameters (`?cat=...&sub=...&q=...&sort=...`) via `replaceState`.
- **Modal Portals, Focus Trapping & Semantic Product Cards (`menu-web/src/hooks/useFocusTrap.ts`, `ProductModal.tsx`, `CartDrawer.tsx`, `CategorySidebar.tsx`, `FeedbackSection.tsx`, `ProductCard.tsx`, `App.tsx`):**
  - Portaled `ProductModal`, `CartDrawer`, and the product-not-found dialog to `document.body` (fixing desktop sticky-sidebar overlap during open animations) and synced dynamic tenant CSS variables to `:root`.
  - Added reusable `useFocusTrap.ts` across modals/sheets with Tab cycling and focus restoration (plus deterministic focus return to `.cart-fab` on closing `CartDrawer`).
  - Refactored `ProductCard.tsx` to use a stretched semantic `<button className="product-card-trigger">` inside `<h3>`, removing nested buttons inside `<article role="button">`.
- **Artisanal Patisserie Design Polish & UX Dilemma Resolution (`menu-web/index.html`, `menu-web/src/styles.css`, `CategorySidebar.tsx`, `ProductCard.tsx`, `ProductCard.test.tsx`, `OffersBanner.tsx`, `App.tsx`):**
  - Paired `Cairo` (`400–900`) with `Fraunces` (English display serif) and `Plus Jakarta Sans` (English UI/body), replaced ALL-CAPS `.sidebar-label` with sentence-case + gold accent bar, elevated the Hero with a subtle geometric diamond lattice and inset gilded frame, added top photo scrims and crafted medallion fallbacks (dimmed behind `"غير متوفر"` sold-out overlays), enabled Swiper `observer` + `observeParents` for clean viewport resizing, added `overflow-wrap: anywhere` on card descriptions, and added action-answering micro-interactions (Cart FAB add-bump, stepper pop, favorite ring burst, option check pop).
  - Disambiguated the mobile categories bar by converting `الأقسام` into a neutral soft-bordered `12px` rounded-square sheet trigger (`⊞ الأقسام ⌄` / `⊞ Menu ⌄`) separated by a vertical hairline divider (`.category-bar-divider`) so only the active category uses solid brand fill, softened active filter chips (`الكل`, etc.) to a tinted-outline state, and aligned `--nav-h` / `scroll-margin-top` so category headings never clip under the sticky bar.
  - Resolved `أضف` vs. `اختر` confusion on product cards by styling instant 1-tap add (`+ أضف`) as a solid primary button and customizable items as a distinct outlined secondary button with an explicit option label (`اختر الحجم <` / `Choose size ›` or `اختر الخيارات <`) paired with a `يبدأ من` (`From`) starting-price cue (covered in `ProductCard.test.tsx`).
- **Admin Dashboard Mobile & Accessibility Polish (`dashboard-web/src/components/DashboardLayout.tsx`, `CreateResourceModal.tsx`, `pages/ResourcesPage.tsx`, `pages/LoginPage.tsx`, `styles.css`, `crud.css`):**
  - Converted mobile `/products` rows (`<= 600px`) into clean 2-row cards with full-width titles, inline price, and `40×40px` Edit/Duplicate/Delete buttons spaced `8px` apart, plus `aria-label` on the mobile `+` Add button and `aria-hidden="true"` on icons.
  - Added `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `overscroll-behavior: contain`, and opaque Dark-mode surface (`#132826`) to `CreateResourceModal.tsx`, added a skip-to-content link, `42×42px` mobile header controls, `aria-label` on the mobile storefront link, solid Light/Dark scrolled headers, `:focus-visible` focus rings, `touch-action: manipulation`, and a password show/hide toggle + `spellCheck={false}` on `LoginPage.tsx`.

### 1.31 Landing & Dedicated Menu Split, Top Search & Filter Popup, Responsive Product Views with Recommendations, Responsive Auto-Hide Mobile Navbar, Unified "عرض" Card CTA & Dashboard Sync (2026-12-24)

- **Landing (`/`) & Dedicated Menu (`/menu`) Storefront Split (`menu-web/src/utils.ts`, `seo.ts`, `App.tsx`, `components/LandingPage.tsx`, `components/Header.tsx`, `components/MenuTour.tsx`, `components/MenuSkeleton.tsx`, `app.test.ts`, `styles.css`):**
  - Separated the public storefront into an editorial **Landing Page** (`/`, `LandingPage.tsx` with gilded Hero + `تصفح المنيو` / `Explore Menu` primary CTA, Offers slider, visual `أقسام المنيو` category grid, 6-item `مختاراتنا لك` signature picks + full-menu CTA, `Locations`, and `FeedbackSection`) and a dedicated **Menu Page** (`/menu`, reserved `"menu"` route segment in `utils.ts`, with backward-compatible query parameter detection such as `?cat=...` routing to `menu`).
  - Added distinct page titles and route view metadata in `seo.ts`, extended `MenuSkeleton.tsx` with `"landing"`, contained `.landing-page` and `.landing-section` grids with `minmax(0, 1fr); min-width: 0` to prevent mobile Swiper overflow, and added unit tests in `app.test.ts`.
- **Top Search Bar & Accessible Filter Popup on `/menu` (`menu-web/src/components/FilterModal.tsx`, `App.tsx`, `styles.css`):**
  - Placed the search input and a dedicated **`تصفية` / `Filter`** trigger button (with active-filter count badge) at the top of `/menu` (`.menu-command-bar`), paired with dismissible active filter summary pills (`.active-filters-bar`) and the hybrid desktop sticky sidebar / mobile sticky category bar.
  - Built portaled `FilterModal.tsx` (Desktop centered dialog / Mobile bottom sheet) with `useFocusTrap`, `Escape` dismissal, `overscroll-behavior: contain`, sort radio options, availability/discount/featured/favorites/unit toggles, smart badge filters, live result count CTA, and reset button.
- **Responsive Product Views & "You May Also Like" Recommendations (`menu-web/src/recommendations.ts`, `components/ProductModal.tsx`, `App.tsx`, `app.test.ts`, `styles.css`):**
  - Added pure `getRecommendedProducts` helper (`recommendations.ts`, covered in `app.test.ts`) ranking same-category → sibling-subcategory → cross-category available items.
  - Wired responsive product presentation (`matchMedia("(min-width: 768px)")`): Desktop renders a full Product Page (`asPage={true}`) with borderless choice pills, stacked Quantity/Notes fields (`:is(.modal, .product-page-card)`), and a 4-column **"منتجات قد تعجبك / Products you may like"** grid; Mobile preserves the drag-to-dismiss bottom-sheet modal (`asPage={false}`) with a horizontal-swipeable **"قد يعجبك أيضًا / You may also like"** rail and `replaceProductInModal` (`replaceState`) so closing returns to `/menu` in 1 tap.
- **Responsive Multi-Breakpoint Navbar & Mobile Scroll-Hide Behavior (`menu-web/src/components/Header.tsx`, `styles.css`):**
  - Rebuilt `.site-header` layout across Desktop (`>= 1025px` single row), Tablet (`721px–1024px` inline nav + docked delivery strip), and Mobile (`<= 720px` full brand + utilities Row 1, symmetric 2-column `الرئيسية | المنيو` Row 2, compact delivery strip Row 3), with a live `ResizeObserver` syncing `--nav-h` (keeping `.topbar` `min-height` static to prevent observer feedback loops).
  - Added a mobile-only (`<= 720px`) scroll-direction controller in `Header.tsx` that naturally docks and hides `.site-header` when scrolling down while keeping `.category-sidebar` sticky at `top: 0`, and smoothly reveals `.site-header` (with `.category-sidebar` docked flush underneath) when scrolling back up — animating both via GPU-composited `transform: translate3d(...)` for zero sticky-`top` compositor lag, with guards for bottom rubber-banding, open modals/status popovers, and keyboard focus.
- **Unified Product Card `عرض` / `View` Action Pill (`menu-web/src/components/ProductCard.tsx`, `ProductCard.test.tsx`, `styles.css`):**
  - Unified the action button across ALL product cards (simple, multi-option, and unavailable in a muted `.is-unavailable` state) to a single consistent **`عرض`** (AR) / **`View`** (EN) pill (`.card-view-pill`) with directional chevron while keeping the `يبدأ من` / `From` price prefix for sized items; updated `ProductCard.test.tsx`.
- **Dashboard & API Synchronization (`api-server/src/routes/dashboard.routes.ts`, `dashboard-web/src/pages/BrandingPage.tsx`, `QrPage.tsx`, `demo/demoSandbox.ts`, `crud.css`):**
  - Updated `GET /api/dashboard/qr` (and mirrored it in `demoSandbox.ts`) to accept `?target=home|menu` (default `"home"`) and return `{ url, homeUrl, menuUrl, target, svg, png }`.
  - Updated `QrPage.tsx` with a segmented target toggle (**الصفحة الرئيسية (الواجهة)** default vs **صفحة المنيو المباشر (`/menu`)**) plus an alternate-URL quick-copy box.
  - Updated `BrandingPage.tsx` with a **الرئيسية / المنيو** Live Preview switcher, clearer Landing Hero scope labels, and `Plus Jakarta Sans` & `Fraunces` English font options.

### 1.32 Cart Drawer Full-Height Viewport Fix, Bulletproof Fixed-Body Scroll Lock & 3-Zone Desktop Navbar Alignment (2026-12-24)

- **Cart Drawer Bottom-Gap & Scroll-Lag Fix (`menu-web/src/components/CartDrawer.tsx`, `components/Header.tsx`, `styles.css`):**
  - Replaced `height: 100dvh; max-height: 100dvh` on `.cart-drawer` (and `max-height: 62dvh` on `.cart-foot`) with `height: 100%; max-height: 100%` (and `max-height: 60%`) inside `.cart-overlay { position: fixed; inset: 0; width: 100%; height: 100%; overflow: hidden; overscroll-behavior: none; touch-action: none; }` so mobile browser address-bar height shifts never leave a gap showing the underlying landing/product page below the **"اطلب عبر واتساب"** button.
  - Added `overscroll-behavior: contain; touch-action: pan-y` on `.cart-drawer`, `.cart-drawer-scroll`, and `.cart-foot`, removed idle `will-change: transform` when the drawer is closed (preventing stale mobile GPU textures), switched slide animation to `translate3d`, and stretched `.cart-drawer` to `width: 100%` at `<= 520px`.
  - Replaced `body { overflow: hidden }` with a fixed-body scroll lock (`body { position: fixed; top: -savedScrollY }` + `html/body` `overflow: hidden; overscroll-behavior: none`) separated from the `Escape` keydown listener so wheeling/swiping anywhere in the cart cannot scroll the underlying page, restoring exact `window.scrollY` on close while pausing `Header.tsx` scroll updates.
- **3-Zone Balanced Desktop & Laptop Navbar (`menu-web/src/components/Header.tsx`, `styles.css`):**
  - Wrapped `.closed-floating` + vertical `.header-end-divider` + `.header-actions` in `.header-end` (`display: contents` below `1200px` so tablet/mobile wrapping rules stay intact).
  - Upgraded Wide Desktop (`>= 1200px`) `.topbar` to a 3-column symmetric CSS grid (`minmax(0, 1fr) auto minmax(0, 1fr)`) placing the Brand (`48px` logo + single-line cafe title + slogan) at Start, `الرئيسية | المنيو` (`Home | Menu`) dead-center, and the delivery timing pill + divider + Theme/Language controls harmonized at `38–40px` height at End, with `.closed-floating-popover` anchored via `inset-inline-end: 0` so it opens inward without viewport clipping in both RTL and LTR.
  - Balanced Compact Laptop & Tablet (`721px–1199px`) Row 1 (`flex: 1 1 0` on `.brand-group` and `.header-actions` keeping `.header-nav` centered) with the full-width delivery strip cleanly docked underneath on Row 2.

### 1.33 Android Chrome Cart Drawer `100svh` Bottom-Gap Fix & Non-Passive Boundary Scroll Guards (2026-12-24)

- **Android Chrome Collapsed-URL-Bar Viewport Sync (`menu-web/src/components/CartDrawer.tsx`, `styles.css`):**
  - Removed `height: 100%` from `.cart-overlay` (leaving `top: 0; right: 0; bottom: 0; left: 0; align-items: stretch;`) and removed `body { position: fixed }` (which caused Android Chrome to snap the fixed overlay to `100svh` when the top URL bar was collapsed, exposing a ~56dp strip of the menu beneath the WhatsApp order button).
  - Added live `window.visualViewport` pixel height & offset synchronization on `.cart-overlay` (`Math.max(window.innerHeight, visualViewport.height)` normally, switching to `visualViewport.height` while editing an `<input>`/`<textarea>` so the CTA stays above the software keyboard) across open, `requestAnimationFrame`, `visualViewport` `resize`/`scroll`, `window.resize`, and `focusin`/`focusout`.
  - Replaced fixed-body locking with `html`/`body` `overflow: hidden; overscroll-behavior: none;` plus non-passive `wheel` and `touchmove` boundary guards on `.cart-overlay` (`findScrollableAncestor`) so internal cart scrolling stays smooth while boundary/footer swipes never leak into the background page or shift Chrome's URL bar.
  - Added a `box-shadow: 0 140px 0 0 var(--surface)` bottom safety bleed on `.cart-overlay.open` at `<= 520px` so OS toolbar transition frames never expose underlying page content.

### 1.34 Route-Aware Website & Single-Product Skeletons, Centered Card-Free Empty Cart, Slug-Only URLs & Product Photo Hover Fix (2026-12-24)

- **Route-Aware Website Skeletons & Dedicated Single-Product Skeleton (`menu-web/src/components/MenuSkeleton.tsx`, `ProductSkeleton.tsx`, `MenuSkeleton.test.tsx`, `ProductModal.tsx`, `SmartImage.tsx`, `App.tsx`, `styles.css`):**
  - Rebuilt `MenuSkeleton.tsx` to match the post-split storefront across every route: 3-zone Desktop / 2-row Tablet & Mobile Header (with neutral delivery-pill placeholder and live `الرئيسية | المنيو` tabs), Landing (`/`, Hero + CTA, split Offers banner with mobile photo-on-top, visual `أقسام المنيو` category grid, 6-card `مختاراتنا لك` grid with unified `عرض` pill shape), Menu (`/menu`, no Hero, sticky category sidebar/strip with `الأقسام` trigger, top Search + `تصفية` Filter command bar, grid/list product cards), and cold-load Product (`/product/:slug`).
  - Created `ProductSkeleton.tsx` supporting Desktop full product page (`asPage={true}` with 4-column related products grid) and Mobile bottom-sheet modal (`asPage={false}` with drag handle and 3-item related rail), wired into both `App.tsx` `<Suspense>` fallbacks when clicking product cards and `MenuSkeleton.tsx` on cold `/product/:slug` loads; added unit tests in `MenuSkeleton.test.tsx`.
  - Added in-place HD photo shimmer inside `ProductModal.tsx` (`SmartImage.tsx` `onLoaded` cached-image check) and preserved the `transform .55s cubic-bezier(.16, 1, .3, 1)` hover zoom transition on `.modal-art > img.is-loaded`.
- **Centered Card-Free Empty Cart State (`menu-web/src/components/CartDrawer.tsx`, `styles.css`):**
  - Removed the dashed border/card background from `.cart-drawer-empty`, omitted empty `.cart-lines`, and centered the empty state both horizontally and vertically inside `.cart-drawer-scroll` via `.cart-drawer-scroll.is-empty` / `:has(.cart-drawer-empty)` + `margin: auto`.
- **Slug-Only URLs & Query Parameters (`menu-web/src/utils.ts`, `App.tsx`, `components/LandingPage.tsx`, `app.test.ts`):**
  - Added `getCategorySlug` and `findCategoryByParam` in `utils.ts` (covered in `app.test.ts`) and updated `LandingPage.tsx` and `App.tsx` so `?cat=` and `?sub=` query parameters always write readable deduplicated slugs (e.g. `/menu?cat=oriental-sweets&sub=kunafa`) rather than raw MongoDB `_id`s, while still resolving any legacy bookmarked ID links and auto-normalizing them to slugs.

### 1.35 Collapsible Mobile `/menu` Header, Multi-Skill UI/UX & React Perf Polish, «فلترة» Copy & Empty Category Filtering (2026-12-25)

- **Collapsible Mobile `/menu` Header (`menu-web/src/components/Header.tsx`, `MenuSkeleton.tsx`, `styles.css`):**
  - Collapsed Row 2 (`الرئيسية | المنيو`) and Row 3 (delivery status bar) by default on Mobile `/menu` (`<= 720px`) behind a compact live-status-dot + chevron toggle (`.header-expand-toggle`) in Row 1, shrinking `.site-header` from `143px` to `57px` (~100px more product area above the fold) with outside-click / `Escape` / route-change auto-collapse and live `ResizeObserver` `--nav-h` sync.
  - Locked Row 1 to a single non-wrapping line down to `360px` width (`flex-wrap: nowrap` when compact, `flex: 1 1 0; min-width: 0` on `.brand-group`, and compact `38px` controls below `520px`) in both collapsed and expanded states.
- **Visual & UX Polish (`menu-web/src/styles.css`, `FilterModal.tsx`, `MenuSkeleton.tsx`, `App.tsx`):**
  - Fixed `.modal-total` gap (`gap: 4px 12px`), stretched Desktop Product Page `.product-page-card .modal-art.has-photo > img` to fill 100% height (zero black bottom band), locked Landing `مختاراتنا لك` to a 3-col desktop / 2-col mobile grid regardless of `/menu` List view, upgraded Desktop List view (`>= 1100px`) to 2-column horizontal cards, fixed mobile List discounted price spacing, upgraded dark-mode no-photo `ProductModal` placeholder contrast, hid `.filter-modal-body` scrollbars with `28px` bottom breathing room, standardized all Arabic filter labels to **«فلترة»** / **«خيارات الفلترة»**, and filtered out zero-product categories and subcategories from `categoryGroups` in `App.tsx` so empty `0 أصناف` cards never appear on the public menu or Category Explorer.
- **React Performance Optimizations (`menu-web/src/App.tsx`, `ProductCard.tsx`, `LandingPage.tsx`, `ProductModal.tsx`, `CartDrawer.tsx`):**
  - Removed unused legacy cart props (`cartQuantity`, `onQuickAdd`, `onQuickChangeQty`, `simpleCartQtyByProduct`) so `React.memo(ProductCard)` no longer re-renders the grid on cart updates, hoisted `DRINK_NAME_RE`, skipped `reconcileCart` while `CartDrawer` is closed, added intent-based chunk preloading (`preloadProductModal` & `preloadCartDrawer`), wrapped category/subcategory/filter/view-mode updates in `startTransition`, conditionally mounted `FilterModal` only when open, and shared `categoriesById` with `LandingPage`.

### 1.36 In-Place Conditional Skeleton Inside `ProductModal` (Zero Double Mount/Unmount) (2026-12-25)

- **Single-Mount Product Modal & Page Shell (`menu-web/src/components/ProductSkeleton.tsx`, `ProductModal.tsx`, `App.tsx`):**
  - Extracted `ProductSkeletonInner` in `ProductSkeleton.tsx` and added a `loading?: boolean` prop to `ProductModal.tsx` so the outer `.overlay > .modal` (Mobile) and `.product-page-card` (Desktop) stay mounted once and conditionally swap between `<ProductSkeletonInner />` and real product content without unmounting/remounting the overlay.
  - Imported `ProductModal` directly in `App.tsx` (removing the `<Suspense>` fallback swap on tap), eliminating the mobile double open/close animation flash when opening a product card while keeping in-place HD photo shimmer inside `.modal-art` and `ProductSkeleton` for cold `/product/:slug` loads.

### 1.37 Mobile First-Tap Product Card Reliability & Unavailable Overlay Fix (2026-12-25)

- **1-Tap Mobile Card & `عرض` Button Fix (`menu-web/src/components/ProductCard.tsx`, `styles.css`):**
  - Removed the fragile `.product-card-trigger::after` stretched overlay (which was clipped on mobile by `h3 { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2 }`) and converted the **`عرض` / `View`** pill into a real `<button type="button">` alongside a direct `onClick` handler on `<article className="product-card">` (ignoring `.product-fav-btn`).
  - Added `touch-action: manipulation` on `.product-card` and `.product-card-trigger` and `pointer-events: none` on `.product-art b` (`"غير متوفر"`) and `.discount-badge` so unavailable and discounted cards open reliably on the very first tap across the entire card surface.

### 1.38 Mobile Header Outside-Click Shift Fix & `.card-view-pill` Tap Polish (2026-12-25)

- **Preventing Header Collapse From Swallowing First Tap (`menu-web/src/components/Header.tsx`, `styles.css`):**
  - Switched `Header.tsx`'s `mobileExtrasOpen` outside-click listener from `pointerdown` (which collapsed `<header>` by ~86px before `click` fired, shifting buttons upward and swallowing the first tap) to `click` in the capture phase (`document.addEventListener("click", onOutsideClick, true)`), so tapping `عرض` opens the product on click #1 AND cleanly collapses the expanded header.
  - Added `position: relative; z-index: 2; touch-action: manipulation` and tactile `:active` press scale on `.card-view-pill` in `styles.css`.

### 1.39 Dashboard String-Draft Number Inputs & Clean Category Explorer Modal (2026-12-25)

- **Dashboard Number Inputs (`dashboard-web/src/components/CreateResourceModal.tsx`, `dashboard-web/src/pages/OffersPage.tsx`):**
  - Refactored numeric form fields (`price`, `oldPrice`, `discountValue`, `sizeChoices`/`extraChoices` `priceDelta`, `sortOrder` in `CreateResourceModal.tsx`; `discountValue` and bundle item `quantity` in `OffersPage.tsx`) from `number` state defaulting to `0` to string draft state with placeholders.
  - New forms now start empty instead of pre-filled with `0`, users can freely clear inputs while typing without `Number("")` snapping back to `0`, and values are validated and parsed to numbers on submit (defaulting optional fields like `priceDelta` and `sortOrder` to `0` when blank).
- **Menu Category Explorer Modal (`menu-web/src/components/CategorySidebar.tsx`, `menu-web/src/styles.css`):**
  - Removed nested subcategory chips from inside the Category Explorer bottom sheet (`أقسام المنيو`), rendering each top-level category as a uniform 2-column button card so sibling cards never stretch unevenly or show empty vertical voids. Subcategory filtering remains available on the main menu view after selecting a category.
  - Cleaned up unused `.category-explorer-subs` and `.category-explorer-subchip` CSS rules.

### 1.40 Hide Subcategory Pills in All-Items Showcase Mode (2026-12-25)

- **Cleaner All-Items Showcase (`menu-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Removed `.showcase-sub-pills` from each section in the `كل الأصناف` (All Items) showcase view so the overview stays uncluttered; subcategory filter pills now appear exclusively when a specific main category is selected.
  - Removed the unused `.showcase-sub-pills` CSS rules from `menu-web/src/styles.css`.

### 1.41 Dashboard UX, Server-Side Pagination, Inline Validation, Identity Curated Picks & Read-Only Detail Views (2026-12-25)

- **Ordering, Submit Lock & Loading Spinners (`dashboard-web/src/components/CreateResourceModal.tsx`, `DeliveryTimingCard.tsx`, `OffersPage.tsx`, `RolesPage.tsx`, `BrandingPage.tsx`, `api-server/src/routes/dashboard.routes.ts`):**
  - `sortOrder` now starts from `1` (`min="1"`, placeholder `"1"`, default `1`) while remaining backwards-compatible with existing `0` records.
  - Wrapped dashboard forms in `<fieldset className="form-fieldset" disabled={isPending}>` and added inline `<LoaderCircle className="spin-icon" />` submit button spinners so inputs cannot be edited mid-submit.
- **Dashboard Table Contrast, Mobile Card Layout & Read-Only Detail Modals (`dashboard-web/src/pages/ResourcesPage.tsx`, `components/ResourceDetailModal.tsx`, `OffersPage.tsx`, `crud.css`):**
  - Separated English name (`.item-en`), single-line category chip (`.item-cat-pill`), and date (`.item-date`), and color-coded table actions semantically (View sky, Edit teal, Copy gold, Delete rose) across light/dark themes.
  - Fixed mobile `.tr:not(.head)` grid layout so `.item` spans full width (`1 / -1`), price & status sit cleanly on row 2, and `.actions` spans a dedicated full-width bottom bar.
  - Added read-only detail modals (`ResourceDetailModal.tsx` for products/categories/locations and an Offer Detail Modal in `OffersPage.tsx`) so viewers and editors can inspect full details without entering edit mode.
- **Server-Side Pagination & Offers `originalPrice >= customPrice` (`api-server/src/routes/dashboard.routes.ts`, `dashboard-offer.routes.ts`, `dashboard-web/src/pages/ResourcesPage.tsx`, `OffersPage.tsx`):**
  - Added opt-in server-side pagination (`?page=&limit=` plus MongoDB search/filter/sort) on `GET /dashboard/products`, `/categories`, `/locations`, and `/offers` while preserving array/legacy responses when `page` is omitted.
  - Updated standalone offer validation on both API and UI to allow `originalPrice >= customPrice` and added smooth scroll-to-form when clicking Edit in `OffersPage.tsx`.
- **Inline Field-Level Form Validation (`CreateResourceModal.tsx`, `OffersPage.tsx`, `RolesPage.tsx`, `BrandingPage.tsx`, `crud.css`):**
  - Added per-field `aria-invalid`, inline `.field-error` messages directly beneath invalid inputs, and automatic focus + scroll to the first invalid field on submit.
- **Identity: Curated «مختاراتنا لك» Picks & Section Visibility (`api-server/src/branding-defaults.ts`, `models.ts`, `dashboard.routes.ts`, `dashboard-web/src/pages/BrandingPage.tsx`, `menu-web/src/types.ts`, `components/LandingPage.tsx`, `crud.css`):**
  - Added `branding.landing` (`showOffers`, `showCategories`, `showPicks`, `showLocations`, `showReviews`, `picksEyebrow`, `picksTitle`, `pickProductIds`) so admins can hide/show any landing section, customize the «مختاراتنا لك» title/eyebrow, and manually pick up to 12 products (with a hidden-scrollbar product picker list).
- **Roles, Overview Permissions & Mobile Menu Grid Descriptions (`dashboard-web/src/pages/RolesPage.tsx`, `permissions.ts`, `OverviewPage.tsx`, `crud.css`, `menu-web/src/styles.css`):**
  - Selecting a role preset when creating a new role auto-fills `name`, `description`, and `permissions`; added smooth scroll-to-form on role edit and bottom padding on `.role-grants-wrap` chips.
  - Hid the «نشاط المنيو» analytics card on `OverviewPage.tsx` when `!canViewAnalytics` and expanded the remaining chart card cleanly.
  - Enabled a compact 2-line clamped description snippet on mobile grid product cards (`menu-web/src/styles.css`) to eliminate the empty vertical gap between title and price divider.

### 1.42 Hidden Modal Scrollbars, Bottom FAB Clearance & Detail Broken-Image Guard (2026-12-25)

- **No Scrollbars in Modals (`dashboard-web/src/crud.css`, `menu-web/src/styles.css`):**
  - Hid native scrollbars across `.dialog`, `[role="dialog"]`, `[role="alertdialog"]`, and their scrollable children in both apps while preserving smooth wheel/touch scrolling.
- **Dashboard Bottom Clearance & Detail Image Guard (`dashboard-web/src/styles.css`, `dashboard-web/src/components/ResourceDetailModal.tsx`):**
  - Added `92px` bottom padding to `.content main` on desktop and mobile so the fixed bottom-left scroll-to-top button never overlaps pagination (`التالي`) or bottom action bars.
  - Added an `onError` fallback on `.detail-media img` in `ResourceDetailModal.tsx` so broken product image URLs hide cleanly.

### 1.43 Smooth Menu Modal Closing, Cart Extras/Notes Collapse & Consistent Discount Badges (2026-12-25)

- **Smooth Modal Closing (`menu-web/src/components/ProductModal.tsx`, `FilterModal.tsx`, `CategorySidebar.tsx`, `styles.css`):**
  - Added `200ms` exit animations (`.is-closing` with `overlay-hide`, `modal-hide`, and mobile `sheet-hide`, honoring `prefers-reduced-motion: reduce`) across `ProductModal`, `FilterModal`, and the Category Explorer bottom sheet so closing via `×`, backdrop click, `Escape`, or selection animates out smoothly instead of unmounting instantly.
- **Cart Extras & Note Hide/Show Toggles (`menu-web/src/components/CartDrawer.tsx`, `styles.css`):**
  - Collapsed selected product extras by default behind a toggle button (`الإضافات (N) · تعديل` / `إخفاء الإضافات`) while preserving the extras subtotal in the price summary line.
  - Kept the note toggle button (`إضافة ملاحظة` / `تعديل الملاحظة` / `إخفاء الملاحظة`) visible so users can hide and re-open the note textarea anytime, with a compact clickable 1-line preview (`.cart-note-preview`) when collapsed with text.
- **Consistent Product Discount Badge (`menu-web/src/components/ProductModal.tsx`):**
  - Aligned `ProductModal` discount badges with `ProductCard` so fixed discounts show `-X ج.م.` and percentage discounts show `-X%` consistently across card and detail views.

### 1.44 Bottom-Sheet Drag Polish, Full-Body Drag-to-Dismiss & Dashboard Textarea Styling (2026-12-25)

- **No Open-Animation Replay on Cancelled Drag (`menu-web/src/components/ProductModal.tsx`, `CategorySidebar.tsx`, `styles.css`):**
  - Added `.has-dragged { animation: none; }` once a sheet's drag handle is touched during an open session so dragging down and back up smoothly settles to `translateY(0)` without replaying `modal-reveal` / `overlay-reveal`.
- **Full-Body Drag-to-Dismiss on Product Modal (`menu-web/src/components/ProductModal.tsx`, `styles.css`):**
  - Enabled scroll-aware downward drag-to-dismiss from anywhere on the `ProductModal` body when scrolled to the top (`scrollTop <= 1`, `8px` slop, ignoring inputs/textareas/selects), matching the drag handle's live physics.
- **Dashboard Textarea Polish & Thin Colored Scrollbars (`dashboard-web/src/crud.css`):**
  - Upgraded all dashboard `<textarea>` elements with refined rounded shape (`14px`), comfortable height (`92–220px`), smooth focus ring, and sleek `5px` custom colored scrollbars (brand teal in light mode, warm gold in dark mode) with transparent tracks while keeping modal container scrollbars hidden.

### 1.45 Final Pre-Launch Audit Fixes Across Dashboard & Public Menu (2026-12-25)

- **Dashboard Modals, Drawer A11y & Form Polish (`dashboard-web/src/components/CreateResourceModal.tsx`, `ResourceDetailModal.tsx`, `DashboardLayout.tsx`, `pages/OffersPage.tsx`, `AccountPage.tsx`, `ChangePasswordPage.tsx`, `OrderingSettingsPage.tsx`, `StaffPage.tsx`, `RolesPage.tsx`, `crud.css`):**
  - Portal-mounted `CreateResourceModal`, `ResourceDetailModal`, and `OffersPage`'s Offer Detail modal into `document.body` with `.overlay { z-index: 120 }` and deepened dark-mode overlay (`rgba(4, 14, 14, 0.88)`) and `.detail-dialog` surface (`#132826`) so the scroll-to-top FAB never overlaps modals.
  - Added `onError` image guard and explicit `width`/`height` on Offer Detail and Resource Detail preview images; added `aria-hidden="true"` and `inert` on the closed mobile sidebar drawer.
  - Fixed Product modal description labels (`الوصف بالعربية` / `English description`, reserving "address" for Locations), bumped mobile table action buttons to `44×44px`, fixed `RolesPage` builtin card spacing & concise placeholders, and standardized `<fieldset disabled>`, `<LoaderCircle>` spinners, and Unicode `…` across Account, ChangePassword, OrderingSettings, and Staff forms.
- **Public Menu Cart Validation, Footer Clearance & Grid Polish (`menu-web/src/components/CartDrawer.tsx`, `App.tsx`, `styles.css`):**
  - Removed redundant top toast and bottom alert banner on client-side cart customer validation so inline field errors appear once and focus/scroll cleanly without overlapping the cart header.
  - Increased mobile `footer.site-footer` bottom padding to `148px` so footer social icons and buttons clear the floating Cart bar and Back-to-Top FAB.
  - Increased `كل الأصناف` showcase section preview from 4 to 6 items for balanced 3-column desktop / 2-column mobile rows (no orphan 4th card) and centered `.modal-art:not(.has-photo)` fallback icons vertically.
- **Reference-Counted Page Scroll Lock (`menu-web/src/scrollLock.ts`, `scrollLock.test.ts`, `CartDrawer.tsx`, `ProductModal.tsx`, `FilterModal.tsx`, `CategorySidebar.tsx`, `OffersBanner.tsx`):**
  - Added `lockPageScroll()` so overlapping modals/drawers restore `html`/`body` overflow and overscroll styles safely only when the final active lock releases.

### 1.46 Preserve Underlying Page State on Product Modal Close & Stay on Product After Add-to-Cart (2026-12-26)

- **Untouched Background Page on Product Modal Open/Close (`menu-web/src/App.tsx`):**
  - Removed automatic `setSelectedCategoryId` / `setSelectedSubcategoryId` synchronization inside the `/product/:slug` route normalization `useEffect` so opening and closing a product modal (from Landing, All Menu showcase, or any category/subcategory/search/filter view) never mutates the underlying page or jumps to the product's category.
- **Stay on Same Product After Adding to Cart (`menu-web/src/components/ProductModal.tsx`):**
  - Removed the automatic `requestClose()` call from the **«أضف إلى السلة» / «Add to cart»** click handler so adding a product adds it to the cart and shows the confirmation toast without closing the product modal or navigating away, letting customers immediately add additional sizes/options of the same product.

### 1.47 Fix Landing Section Link Hover Text Contrast in Light & Dark Modes (2026-12-26)

- **Scoped Eyebrow Selector (`menu-web/src/styles.css`):**
  - Scoped `.landing-section-head span` and `[data-theme="dark"] .landing-section-head span` to `.landing-section-head > div > span` so they no longer override the `<span>` text color inside `.landing-section-link` buttons (**«المنيو الكامل» / «Full menu»** and **«عرض كل الأصناف» / «See all items»**), restoring crisp white text on teal hover in light mode and dark `#102423` text on gold hover in dark mode.

### 1.48 Desktop & Compact-Laptop Footer Bottom Clearance Above Floating Cart Bar (2026-12-26)

- **Footer Clearance (`menu-web/src/styles.css`):**
  - Increased desktop `footer.site-footer` bottom padding from `26px` to `calc(104px + env(safe-area-inset-bottom))` (and `calc(148px + env(safe-area-inset-bottom))` at `<= 1260px`) so the `.footer-developer` strip and WhatsApp CTA stay completely clear of the fixed `.cart-fab` bar and `ScrollToTop` button across desktop and laptop widths.

### 1.49 Dynamic Social Link Previews (OG / Twitter Cards) & Dashboard Menu Share Cover Image (2026-12-26)

- **Vercel Bot-Aware OG Preview Handler (`menu-web/api/og.js`, `menu-web/api/_og-render.js`, `menu-web/vercel.json`, `menu-web/src/og.test.ts`):**
  - Added crawler-only Vercel rewrites for `/`, `/menu`, `/product/:product`, `/:tenant`, `/:tenant/menu`, and `/:tenant/product/:product` (preserving `?product=` and `?cat=` query params) matching social link preview crawlers (`WhatsApp`, `facebookexternalhit`, `Facebot`, `Meta-ExternalAgent`, `Twitterbot`, `TelegramBot`, `Discordbot`, `Slackbot`, `LinkedInBot`, `Pinterestbot`, `SkypeUriPreview`, `Viber`, `Embedly`, `vkShare`) without intercepting human browsers or Instagram/Messenger in-app webviews.
  - Dynamically renders product-specific `og:image` (Cloudflare R2 product photo), `og:title` (name + price + business name), `og:description`, `og:url`, and `twitter:card="summary_large_image"` for shared products, and menu/category previews for shared menu links, with `s-maxage=300, stale-while-revalidate=600` Edge caching, Vercel rewrite `req.url` / `req.query.path` path extraction, and graceful fallback; added 5 unit tests in `menu-web/src/og.test.ts`.
- **Dashboard Share Cover Image Control (`dashboard-web/src/pages/BrandingPage.tsx`, `auditFormat.ts`, `demo/demoSandbox.ts`, `api-server/src/branding-defaults.ts`, `media-cleanup.ts`, `routes/dashboard.routes.ts`, `menu-web/src/seo.ts`, `types.ts`):**
  - Exposed `branding.coverImage` as **«صورة مشاركة المنيو (واتساب وماسنجر وإنستجرام)»** (`previewShape="wide"`) in `BrandingPage.tsx`, moved `productsById`/`filteredPickProducts` `useMemo` hooks above the `query.isLoading` early return (fixing React error #310 on `/branding`), wired automatic Cloudflare R2 cleanup for replaced/removed `coverImage` values in `PATCH /api/dashboard/branding` and `cleanupUnusedTenantImage`, and synced client-side `seo.ts` to use `branding.coverImage`.

### 1.50 Editable Kilogram Quantity Stepper Affordance & Product Hint (2026-12-26)

- **Kilogram Quantity Input UX (`menu-web/src/components/QuantityStepper.tsx`, `ProductModal.tsx`, `styles.css`):**
  - Kept `piece` quantities as plain `+`/`-` steppers and upgraded `kg` inputs across ProductModal and CartDrawer to `type="text"` with `inputMode="decimal"`, normalizing Arabic-Indic (`٠-٩`), Persian (`۰-۹`), and Arabic/comma decimal separators (`٫`, `,`) up to 2 decimal places, with `onFocus` auto-select and desktop hover tooltip.
  - Styled `.quantity-stepper output input` as a subtle recessed input box with a dashed bottom underline, `cursor: text`, hover border highlight, and solid brand/gold focus rings in light and dark modes.
  - Added a subtle RTL/LTR start-aligned `.order-field-hint` (`اضغط على الرقم للكتابة` / `Tap the number to type`) directly beneath the Quantity label on `kg` products in `ProductModal.tsx`.

### 1.51 Fix Android Chrome / PWA GPU Tile Glitches on Hero & Product Cards (2026-12-26)

- **Hero & ProductCard Rendering Fixes (`menu-web/src/styles.css`):**
  - Removed `isolation: isolate`, all `radial-gradient` glow layers, and dual `repeating-linear-gradient` layers from `.hero` (keeping a single clean `linear-gradient`) and set `transform: none` on `.hero-mark` on mobile (`<= 720px`) so Android PWA GPUs no longer clip a rectangular glow behind the logo.
  - Removed `content-visibility: auto` and `contain-intrinsic-size` from `.product-card` and `.layout-list .product-card`, changed `.product-card.is-visible` and `@keyframes card-rise-in` `to` from `transform: translateY(0)` to `transform: none`, switched `.smart-badge-*` backgrounds/borders in light and dark modes to solid opaque hex colors to eliminate partial Skia tile corruption on Android Chrome, and set `-webkit-tap-highlight-color: transparent` on `.product-card` and `.product-fav-btn` so tapping the heart icon no longer flashes a gold tap highlight over the entire card.

### 1.52 Root OG Preview Middleware, Cold-Start Timeout & Stale `index.html` Cache Prevention (2026-12-26)

- **Root `/` Social Preview Middleware (`menu-web/middleware.js`, `menu-web/api/og.js`):**
  - Added Vercel Edge Middleware (`menu-web/middleware.js`, `matcher: ["/"]`) to rewrite bot requests on `/` to `/api/og?path=/` (preserving query params) **before** static `dist/index.html` is served, while passing human requests straight through (`x-middleware-next: 1`) so uploaded `branding.coverImage` appears when sharing the root menu URL.
  - Increased `/api/og` Deno Deploy fetch timeout from `4500ms` to `8500ms` for cold starts and shortened fallback `Cache-Control` to `s-maxage=15` when the API is unreachable so transient timeouts are never cached for 5 minutes.
- **Prevent Stale `index.html` White Screen / Stuck PWA Splash (`menu-web/vercel.json`):**
  - Added `Cache-Control: no-cache, no-store, must-revalidate` on `/(index.html)?` so mobile browsers and installed PWAs always fetch the current `index.html` after a deployment instead of requesting removed hashed JS/CSS chunks.

### 1.53 Menu Error Boundary, Curated 6 Landing Categories & Live Cart Sync / Arabic Checkout Errors (2026-12-26)

- **Menu Error Boundary (`menu-web/src/components/MenuErrorBoundary.tsx`, `menu-web/src/main.tsx`):**
  - Wrapped `<App />` in `MenuErrorBoundary` so unexpected runtime errors immediately dismiss `#pwa-splash`, clear stale `waleed-menu-cache-*` `localStorage` entries (preserving cart/favorites), and display a theme-aware bilingual recovery card with a reload button instead of a blank white screen.
- **Curated 6 Landing Categories (`api-server/src/models.ts`, `branding-defaults.ts`, `routes/dashboard.routes.ts`, `dashboard-web/src/pages/BrandingPage.tsx`, `menu-web/src/types.ts`, `components/LandingPage.tsx`):**
  - Limited the Landing Page (`/` «أقسام المنيو») grid to **at most 6 categories**, added `branding.landing.pickCategoryIds` (`max(6)` ObjectIds) plus `["branding", "view"]` read access on `GET /api/dashboard/categories`, and added an **«الأقسام المعروضة في الصفحة الرئيسية (X/6)»** picker with search, removable chips, and automatic fallback reset in `BrandingPage.tsx`.
- **Live Cart Refresh & Arabic Checkout Error Localization (`menu-web/src/App.tsx`, `menu-web/src/components/CartDrawer.tsx`):**
  - Triggered a lightweight ETag-backed `menuQuery.refetch()` on `openCart()` and on checkout `400/404/409` errors so deleted/unavailable products, price changes, or ended offers reconcile immediately inside `CartDrawer`.
  - Added `localizeCheckoutError()` in `CartDrawer.tsx` so backend English order validation messages (such as `"One or more products are unavailable"`) render in clear Arabic when browsing in Arabic.

### 1.54 Custom Domain (`waleed-eltantawy.com`), Cloudflare Workers + Static Assets Migration & `vercel-demo` Branch Split (2026-12-27)

- **Branching Strategy (`vercel-demo` vs `main`):**
  - Created and pushed `origin/vercel-demo` at commit `3720809` (pre-custom-domain) so Vercel (`walid-menu.vercel.app` & `walid-menu-dashboard.vercel.app`) stays isolated for LinkedIn/portfolio demos while `main` tracks production on Cloudflare.
  - Audited `origin/chore/cloud-load-testing`: noted commit `55ea46e` (API async gzip, MongoDB pool tuning, proxy hardening) for cherry-picking when the VPS backend plan is ready; skipped `37558e1` (superseded by Section 1.46).
- **Cloudflare Infrastructure & Custom Domains:**
  - Attached `media.waleed-eltantawy.com` as a custom domain (TLS 1.2+) on R2 bucket `waleed-menu-media`.
  - Attached `waleed-eltantawy.com` and `www.waleed-eltantawy.com` directly as Cloudflare Workers Custom Domains on Worker `waleedeltantawy` (with SSL certs issued).
- **Cloudflare Workers + Static Assets Entrypoints (`menu-web/wrangler.jsonc`, `menu-web/worker.js`, `menu-web/public/_headers`, `dashboard-web/wrangler.jsonc`, `dashboard-web/worker.js`, `dashboard-web/public/_headers`):**
  - Configured `menu-web` (`waleedeltantawy`) with `ASSETS` SPA fallback, `run_worker_first` on HTML routes for live social-crawler OG rendering (reusing `menu-web/api/_og-render.js`), `www` → apex 301 redirect, `observability` logs & traces, and OWASP security + `index.html` no-store headers.
  - Configured `dashboard-web` (`waleed-dashboard`) with `ASSETS` SPA fallback, `run_worker_first: ["/api/*"]` first-party reverse proxy to `API_ORIGIN` (preserving `Cookie`/`Set-Cookie` headers for Chrome & Safari), `observability` logs & traces, and OWASP security headers.
- **Production Domain URLs & Legacy R2 Cleanup (`menu-web/index.html`, `public/robots.txt`, `public/sitemap.xml`, `api/og.js`, `api/_og-render.js`, `vercel.json`, `dashboard-web/index.html`, `dashboard-web/vercel.json`, `api-server/src/routes/public.routes.ts`, `api-server/src/cloudflare-storage.ts`, `api-server/tests/uploads.test.ts`):**
  - Updated canonical, Open Graph, Twitter Card, JSON-LD, fallback origin, `robots.txt`, `sitemap.xml`, and API dynamic sitemap defaults to `https://waleed-eltantawy.com`, and added `https://media.waleed-eltantawy.com` to preconnects and CSP `connect-src`.
  - Added optional comma-separated `CF_R2_LEGACY_PUBLIC_URLS` support in `extractTenantR2ObjectKey` (`cloudflare-storage.ts`) + unit test in `uploads.test.ts` so older images stored with `r2.dev` URLs still clean up safely after switching `CF_R2_PUBLIC_URL` to `https://media.waleed-eltantawy.com`.

### 1.55 VPS Container Hardening, Cloudflare Security/Backups & Monorepo GitHub Actions CI/CD (2026-12-28)

- **API Server VPS & Cloudflare Tunnel Readiness (`api-server/src/config.ts`, `index.ts`, `app.ts`, `middleware/rate-limit-ip.ts`, `routes/*.ts`, `menu-cache.ts`, `tests/menu-cache.test.ts`, `tests/security-hardening.test.ts`):**
  - Bound Express explicitly to `HOST` (default `127.0.0.1`) and `PORT`, added MongoDB pool limits (`maxPoolSize: 10`, timeouts), and added graceful `SIGTERM`/`SIGINT` shutdown (draining HTTP + disconnecting Mongoose with a 10s timeout).
  - Disabled `x-powered-by`, exposed both `GET /health` and `GET /api/health` (`{ ok: true, status: "ok" }`) before rate limiting, and switched response compression from blocking `gzipSync` to async `gzip`.
  - Added `getVisitorIpKey` (`middleware/rate-limit-ip.ts`) reading `cf-connecting-ip` (with IPv4-mapped and IPv6 `/64` normalization) across all rate limiters (`auth`, `upload`, `orders`, `insights`, and a new global `/api` limiter).
  - Ported VPS performance optimizations from `chore/cloud-load-testing` (`55ea46e`): short-TTL tenant/publication cache, concurrent cold-cache menu rebuild coalescing with async `gzipAsync`, bounded `Feedback` aggregation query, and configurable `TRUST_PROXY`.
- **GitHub Actions CI/CD & Dependabot (`.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`):**
  - Added SHA-pinned Node 24 PR CI covering `api-server`, `menu-web`, and `dashboard-web`, plus an automated `api-server` VPS release/rsync/health-check/rollback workflow (`deploy.yml`) and weekly/monthly Dependabot rules.
- **Cloudflare Zone Hardening & Backups Bucket:**
  - Enabled DNSSEC, set SSL/TLS to `Full (strict)`, enabled `Always Use HTTPS`, set Minimum TLS to `1.2`, added a Cache Rule bypassing cache on `api.waleed-eltantawy.com`, and provisioned private R2 bucket `waleed-menu-backups` (`EEUR`) with a 30-day object deletion lifecycle.

### 1.56 Live VPS Cutover (`api.waleed-eltantawy.com`) & Frontend Origin Switch (2026-12-28)

- **VPS API Live & Verified:**
  - Fixed root-anchored `rsync` excludes (`--exclude /src`, `--exclude /tests`, `--exclude /tsconfig.json`) in `.github/workflows/deploy.yml` and grouped/capped Dependabot PRs in `.github/dependabot.yml` (`7b524fd`).
  - First automated `deploy-api` release succeeded on the VPS container and `https://api.waleed-eltantawy.com/health` verified live (`{"ok":true,"status":"ok"}`).
- **Frontend Production API Cutover (`menu-web` & `dashboard-web`):**
  - Switched `API_ORIGIN`, `DEFAULT_API_ORIGIN`, `DEFAULT_API_URL`, `preconnect`, `robots.txt` dynamic sitemap, CSP `connect-src`, and `/api/*` proxy targets from Deno Deploy (`walid-menu.mohamednasr.deno.net`) to `https://api.waleed-eltantawy.com` across `menu-web/wrangler.jsonc`, `worker.js`, `public/_headers`, `index.html`, `public/robots.txt`, `api/og.js`, `vercel.json`, and `dashboard-web/wrangler.jsonc`, `worker.js`, `public/_headers`, `index.html`, `vercel.json`.

### 1.57 Live End-to-End Verification & Full-Bleed Adaptive Maskable PWA Icons (2026-12-28)

- **Live Cloudflare + VPS Verification:**
  - Deployed `waleed-dashboard` Worker and attached Custom Domain `dashboard.waleed-eltantawy.com` (SSL active); updated production `API_URL` fallback in `menu-web/src/App.tsx` and `menu-web/src/insights.ts` (`9644a88`).
  - Verified all live endpoints: `https://api.waleed-eltantawy.com/health` (`200`), `https://dashboard.waleed-eltantawy.com/api/health` (`200` JSON via Worker proxy → Tunnel → VPS), `https://waleed-eltantawy.com/` (`200`, live JS bundle `index-CWA3NCwK.js` confirmed 100% on `api.waleed-eltantawy.com` with zero Deno Deploy references), `https://www.waleed-eltantawy.com/` (`301` → apex), and WhatsApp bot OG preview (`200` with live uploaded `og:image`).
- **Full-Bleed Android Adaptive Maskable PWA Icons (`menu-web/public/manifest.webmanifest`, `dashboard-web/public/manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`):**
  - Generated dedicated `any` (`192×192`, `512×512`) and `maskable` (`192×192`, `512×512` with `#186462` full-bleed background and 78% safe-zone scaling) PNG icons for both `menu-web` and `dashboard-web` so Android home-screen icons fill the circular mask cleanly without a white border ring.
  - Updated `menu-web/public/manifest.webmanifest` `start_url` from `/waleed-eltantawy` to `/`.

### 1.58 Fix Android Chrome GPU Tile Artifacts on Dashboard Table Action Buttons (2026-12-28)

- **Opaque Hex Action Buttons & Tap Highlight (`dashboard-web/src/crud.css`):**
  - Replaced translucent `rgba(...)` backgrounds and borders on `.actions .view-action`, `.edit-action`, `.copy-action`, `.delete-action` (light and dark modes), and dark-mode `.item-cat-pill` with matching solid opaque hex colors to prevent Android Chrome / PWA Skia GPU tile artifacts, and added `-webkit-tap-highlight-color: transparent` on `.actions button`.

### 1.59 Bilingual Cafe Menu Production Seed Script (2026-12-28)

- **Safe Multi-Database Cafe Menu Importer (`api-server/src/seed-cafe-menu.ts`, `api-server/package.json`):**
  - Added `api-server/src/seed-cafe-menu.ts` (and `"seed:cafe"` npm script) to seed a complete bilingual (Arabic + English) 20-category, 196-product cafe menu into a **new, separate MongoDB database** (e.g. `/waleed_cafe`) so the existing demo database (`/waleed_menu`) stays untouched while both `/` and `/menu` work seamlessly via `slug: "waleed-eltantawy"`.
  - Includes required `variantGroups` (Ahmad Tea flavors, Iced Frappuccino flavors, Espresso Single/Double, Turkish & Colombian Coffee Single/Double + Light/Medium/Dark roast, Boba Tea flavors, Milkshake/Yogurt style, Pancake/Mini Pancake style, Hohos/Twinkies roll) and attaches shared dessert `extraGroups` (Nuts +50, Fruits +40, Ice Cream 1 Scoop +15, Marshmallow +20) to Waffles, Pancakes, Sweet Crepes, and Madness in addition to a standalone `إضافات` / `Add-ons` category.
  - Compiles to `dist/seed-cafe-menu.js` for direct `node /srv/api/current/dist/seed-cafe-menu.js` execution on the VPS, and refuses to run against any non-empty database unless `ALLOW_RESET=true` is explicitly provided.

### 1.60 Desktop Category Sidebar Scroll & Numbered Dashboard Pagination (2026-12-28)

- **Independent Desktop Category Sidebar Scroll (`menu-web/src/styles.css`, `menu-web/src/components/CategorySidebar.tsx`):**
  - Bounded `.category-sidebar` on desktop to `max-height: calc(100dvh - var(--nav-h, 74px) - 36px)` with flex-column layout and `overflow-y: auto` + `overscroll-behavior-y: contain` on `.category-list` so users with many categories (e.g. 20+) can scroll through categories independently without scrolling to the bottom of the product list; mobile horizontal pill bar behavior is preserved.
  - Updated `CategorySidebar.tsx` active-item scroll effect to also keep the selected category visible vertically inside the desktop sidebar (`scrollIntoView({ block: "nearest", behavior: "smooth" })`).
- **Numbered Pagination in Dashboard (`dashboard-web/src/components/TablePagination.tsx`, `TablePagination.test.tsx`, `crud.css`, `ResourcesPage.tsx`, `OffersPage.tsx`):**
  - Added reusable `TablePagination` component with smart ellipsis windowing (`buildPaginationTokens`), active page highlight, light/dark mode styling, and Previous/Next controls across `ResourcesPage` and `OffersPage`.

### 1.61 Fix Dashboard Pagination Layout & Light-Mode Colors (2026-12-28)

- **Avoid Sidebar `.app nav` CSS Collision (`dashboard-web/src/components/TablePagination.tsx`):**
  - Replaced `<nav className="table-pagination-controls">` with `<div className="table-pagination-controls" role="navigation">` so global `.app nav` / `.app nav button` sidebar rules in `dashboard-web/src/styles.css` no longer stack Previous/Next vertically or wash out light-mode button text colors.

### 1.62 Hide Native Scrollbar on Desktop Category Sidebar (2026-12-28)

- **Clean Scrollbarless Desktop Category List (`menu-web/src/styles.css`):**
  - Applied `scrollbar-width: none`, `-ms-overflow-style: none`, and `::-webkit-scrollbar { display: none; width: 0; height: 0; }` on `.category-list` (removing extra inline-end gutter padding) so Windows Chromium no longer renders a thick arrowed native scrollbar or squeezes category labels onto two lines while retaining smooth independent wheel/trackpad scrolling.

### 1.63 Bilingual Product Descriptions & Description-Only Updater (2026-12-28)

- **Full Bilingual Cafe Descriptions (`api-server/src/seed-cafe-menu.ts`):**
  - Populated tailored Arabic + English descriptions across all 196 products (20 categories, 0 missing descriptions), preserving existing ingredient lists on cocktails, soda mixes, Red Bull mixes, and sweet crepes.
  - Added `updateCafeDescriptions()` triggered via `--update-descriptions` or `UPDATE_DESCRIPTIONS_ONLY=true`, matching products strictly by `(tenantId, categoryId, name.ar)` to update only `description` without altering prices, images, variants, extras, or dashboard edits, and incrementing `MenuPublication.cacheVersion` to bust the public menu cache immediately.

### 1.64 R2 Category Placeholder Images, `--update-images` Mode & Category Media-Cleanup Guard (2026-12-28)

- **Cloudflare R2 Category Placeholders (`api-server/src/seed-cafe-menu.ts`):**
  - Replaced local `/products/drinks.jpg` and `/products/desserts.jpg` defaults across all 20 categories with their uploaded `https://media.waleed-eltantawy.com/...webp` R2 URLs.
  - Added `updateCafeImages()` (`--update-images` / `UPDATE_IMAGES_ONLY=true`) that updates only `Category.image` and `Product.image` records still using empty or `/products/...` placeholders (preserving all individually uploaded R2 product photos) and increments `MenuPublication.cacheVersion`.
- **Category Reference Guard in R2 Auto-Cleanup (`api-server/src/media-cleanup.ts`, `api-server/tests/uploads.test.ts`):**
  - Added `Category.countDocuments` reference checking to `cleanupUnusedTenantImage` so replacing individual product photos never deletes a shared R2 image still referenced by a category cover, and mocked `Category.countDocuments` in `api-server/tests/uploads.test.ts` (`10/10` passing).

### 1.65 Fix Category Sidebar Shift on Selection (2026-12-28)

- **Prevent Horizontal & Vertical Sidebar Jump (`menu-web/src/styles.css`, `menu-web/src/components/CategorySidebar.tsx`):**
  - Added `overflow-x: hidden` on desktop `.category-list` and `scrollbar-gutter: stable` on `html` so hover `translateX` no longer triggers horizontal overflow and switching between 196-item and 1-item categories no longer shifts the layout when the page scrollbar toggles.
  - Replaced `button.scrollIntoView()` in `CategorySidebar.tsx` with explicit `list.scrollTo({ top })` only when the selected category is clipped outside the visible vertical sidebar bounds, and gated horizontal pill centering strictly on `flexDirection === "row"`.

### 1.66 Dedicated 404 Not Found Screen on Public Menu (2026-12-28)

- **Distinguish HTTP 404 from Network Errors (`menu-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Added `MenuFetchError` preserving HTTP `status` in `fetchMenu()`, disabled React Query retries on `404`, and rendered a branded bilingual **404 — الصفحة غير موجودة / Page Not Found** card with **العودة للرئيسية** (`/`) and **تصفح المنيو** (`/menu`) links instead of showing a misleading connection error for unknown routes.

### 1.67 Brand-Colored QR Code with Centered Logo & 1024px Print PNG (2026-12-28)

- **Branded High-Error-Correction QR API (`api-server/src/routes/dashboard.routes.ts`):**
  - Updated `GET /api/dashboard/qr` to read `Branding.primaryColor` (fallback `#186462`) and `Branding.logo` (fallback `/logo.png`), generate deterministic `SVG` + `1024×1024` `PNG` with `errorCorrectionLevel: "H"` (30% redundancy) and `margin: 2` in the menu's brand color, and return a server-fetched `logoDataUrl` for HTTPS R2 logos so browser canvas export has zero CORS issues.
- **Centered Logo Preview & Print-Ready PNG Export (`dashboard-web/src/pages/QrPage.tsx`, `dashboard-web/src/crud.css`):**
  - Framed the QR preview with a circular white-haloed, brand-ringed logo badge centered over the SVG, and composited the same logo badge onto a `1024×1024` offscreen canvas when clicking **تحميل PNG**.

### 1.68 Skeleton Spacing & Alignment Audit across Menu & Dashboard (2026-12-28)

- **Dashboard Skeletons (`dashboard-web/src/crud.css`):**
  - Fixed zero-gap merged blocks on `.skeleton-qr-grid article` / `section` (`display: grid; gap: 14px / 10px`), scoped `.skeleton-donut-inline .skeleton-chip` (`76×26px`) so overview donut chips no longer inherit the generic `.skeleton` `250px` height, increased `.dashboard-skeleton` top breathing room (`margin-top: 16px`), and standardized spacing across `.skeleton-card-stack`, `.skeleton-ticket`, `.skeleton-form-panel`, and `.skeleton-table-rows`.
- **Menu Skeletons (`menu-web/src/styles.css`):**
  - Added `display: grid; gap: 10px` to `.product-skeleton-page .related-products-head`, separated `.skeleton-prod-action-bar` with top border/padding, stabilized `.skeleton-brand-lines` width (`min-width: 112px`), and aligned vertical rhythm in `.skeleton-landing-page` and `.skeleton-product-body` with the real views.

### 1.69 Bulk Menu Import (Text & CSV Parser, Editable Preview & API) (2026-12-28)

- **Deterministic Arabic/English Menu Parser (`dashboard-web/src/utils/menuTextParser.ts`, `menuTextParser.test.ts`):**
  - Parses both free-form Arabic/English text menus (Arabic-Indic digit normalization `٠-٩`, category headers & separator lines, parenthesized category notes, quoted descriptions, `Single / Double` price lines, and unpriced item flagging) and RFC-4180 CSV/Excel files (UTF-8 BOM supported), plus built-in CSV template download and sample text generator (`5/5` unit tests passing).
- **Bulk Import API Endpoint (`api-server/src/routes/dashboard.routes.ts`):**
  - Added `POST /api/dashboard/menu-import` guarded by `requirePermission("products", "edit")` with Zod validation (up to 60 categories / 500 items), supporting `append` (add new only) and `upsert` (update matching prices/descriptions + add new), unique product slug allocation, audit logging, and immediate menu cache invalidation.
- **Lazy-Loaded 3-Step Import Modal (`dashboard-web/src/components/BulkImportModal.tsx`, `ResourcesPage.tsx`, `crud.css`):**
  - Added **استيراد منيو** button on the Products page loading `BulkImportModal` via `React.lazy` (code-split chunk), featuring drag-and-drop `.txt`/`.csv` upload or paste, inline-editable category/product preview with missing-price warnings, mode switcher, and final import summary in light and dark modes.

### 1.70 Bulk Import Dropzone Polish, Real Product Sizes & Preview Delete Buttons (2026-12-28)

- **Real Product Sizes (`variantGroups`) End-to-End (`dashboard-web/src/utils/menuTextParser.ts`, `menuTextParser.test.ts`, `BulkImportModal.tsx`, `api-server/src/routes/dashboard.routes.ts`):**
  - Extended free-text parser to detect multi-size lines (`Single/Double`, `سنجل/دبل`, `صغير/وسط/كبير`, `S/M/L/XL`) and CSV `الأحجام` (`sizes`) column (`سنجل:35 | دبل:40`), display size chips in preview rows, and persist real `variantGroups` (`الحجم / Size` with `priceDelta`) via `POST /api/dashboard/menu-import`.
- **Dropzone & Preview Action Polish (`dashboard-web/src/components/BulkImportModal.tsx`, `dashboard-web/src/crud.css`):**
  - Hid native `<input type="file">` cleanly with `.bulk-file-input-hidden`, made the entire dropzone clickable with icon badge + file state + clear/replace actions, fixed dark-mode `.bulk-step-pill.is-active` contrast, and styled `.bulk-icon-delete` buttons in the preview tab for both light and dark modes.

### 1.71 Soft Drinks & Desserts Metadata, R2 Placeholders & `--sync-metadata` Mode (2026-12-29)

- **New Categories & Safe Backfill (`api-server/src/seed-cafe-menu.ts`):**
  - Added `سوفت درينك` (`Soft Drinks`, 16 products) and `ديزرت` (`Desserts`, 19 products) to `CAFE_MENU_CATEGORIES` (now 22 categories / 231 products) with English names, bilingual Arabic + English descriptions, and their uploaded Cloudflare R2 placeholder image URLs.
  - Added `syncCafeMetadata()` (`--sync-metadata` / `SYNC_METADATA_ONLY=true`) that fills only missing `name.en`, `description.ar/en`, and empty/placeholder `image` fields on matching categories and products without overwriting prices or custom uploaded photos, then bumps `MenuPublication.cacheVersion`.

### 1.72 Dynamic Brand-Tinted Color System & Synced Dashboard Live Preview (2026-12-30)

- **Dynamic Seed-to-Token Color Derivation (`menu-web/src/themeColors.ts`, `menu-web/src/themeColors.test.ts`, `dashboard-web/src/utils/themeColors.ts`):**
  - Added `deriveThemeColorTokens` (and matching `derivePreviewPalette` in `dashboard-web`) to compute a complete semantic color palette from the 3 dashboard seed pickers (`primaryColor`, `secondaryColor`, `backgroundColor`), including brand depth shades (`--brand-deep`, `--brand-darker`, `--brand-light`, `--brand-dark-btn-start/end`, WCAG auto-contrast `--brand-on`), accent shades (`--gold-light`, `--gold-lighter`, `--gold-deep`, `--gold-on`), harmonized light-mode surfaces/borders/inks, and saturation/lightness-clamped **brand-tinted Dark Mode** surfaces (`--dark-page`, `--dark-surface`, `--dark-surface-soft`, `--dark-surface-hover`, `--dark-border`, `--dark-border-strong`, `--dark-muted`, `--dark-subtle`, `--dark-tag-text`, `--dark-scroll-thumb`).
  - Preserves Waleed's signature dark-teal look for `#186462` while automatically shifting dark surfaces, gradients, and accents cleanly to match any chosen primary/secondary color (e.g., rich dark burgundy for `#581316`).
- **Public Menu Token Injection & CSS Migration (`menu-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Wired `deriveThemeColorTokens` into `App.tsx` (`themeStyles`, `:root` sync for portaled modals/drawers/toasts, and dynamic `<meta name="theme-color">` for light/dark).
  - Replaced ~230 hardcoded teal, dark-teal, and gold hex/`rgba(...)` rules across `menu-web/src/styles.css` (Hero banner, Floating Cart Bar light & dark, Footer, Offers banner, Category Explorer, Product placeholders, Dark Mode surfaces/borders/accents, scrollbars, selection, focus glows) with derived CSS custom properties while preserving semantic emerald/crimson status colors.
- **Dashboard Branding Live Preview Sync (`dashboard-web/src/pages/BrandingPage.tsx`, `dashboard-web/src/crud.css`):**
  - Updated `BrandingPage.tsx` and `.identity-preview.preview-dark` in `crud.css` to consume `derivePreviewPalette` so both Landing and Menu previews in Light and Dark modes match the real menu's derived gradients, brand-tinted dark surfaces, accent highlights, and auto-contrast pills.

### 1.73 Offline-Capable PWA Menu (Service Worker, Stale Cache Fallback & Offline UX) (2026-12-30)

- **Service Worker & CSP/Cache Headers (`menu-web/public/sw.js`, `menu-web/src/pwa.ts`, `menu-web/src/pwa.test.ts`, `menu-web/src/main.tsx`, `menu-web/worker.js`, `menu-web/public/_headers`, `menu-web/vercel.json`):**
  - Added a zero-dependency Service Worker (`public/sw.js`) with 3 versioned caches: `waleed-shell-v1` (core shell + Vite `/assets/*` + Network-First SPA navigation fallback to `/index.html`), `waleed-api-v1` (Network-First with offline fallback for `/api/public/:slug/menu` & `/offers`), and `waleed-media-v1` (Cache-First capped at 180 entries for R2 images and Google Fonts).
  - Registered `/sw.js` in production via `registerOfflineServiceWorker()` in `pwa.ts` / `main.tsx` (covered by unit test in `pwa.test.ts`), added `worker-src 'self'` and Google Fonts to `connect-src` in CSP, and set `Cache-Control: no-cache, no-store, must-revalidate` for `/sw.js` across `worker.js`, `_headers`, and `vercel.json`.
- **Stale-While-Offline Data, Status Banner & Graceful Checkout/Feedback (`menu-web/src/App.tsx`, `menu-web/src/copy.ts`, `menu-web/src/components/CartDrawer.tsx`, `menu-web/src/components/FeedbackSection.tsx`, `menu-web/src/styles.css`):**
  - Updated `readMenuCache` and `fetchMenu` in `App.tsx` to serve the last saved `localStorage` menu when offline regardless of age (`networkMode: "always"`), added live `online`/`offline` listeners with automatic refetch + toast on reconnect, and rendered a bilingual `.offline-banner` below the header.
  - Updated `CartDrawer.tsx` to keep cart items and customer info editable offline while showing `.cart-offline-note` and disabling WhatsApp checkout until reconnected, and added an explicit offline check/message to `FeedbackSection.tsx`.

### 1.74 Allow Cloudflare Web Analytics Beacon in CSP (2026-12-30)

- **CSP Updates (`menu-web/worker.js`, `menu-web/public/_headers`, `menu-web/vercel.json`, `dashboard-web/public/_headers`, `dashboard-web/vercel.json`):**
  - Allowed `https://static.cloudflareinsights.com` in `script-src` and `https://cloudflareinsights.com` in `connect-src` so Cloudflare's automatic Web Analytics beacon no longer triggers CSP console errors on `waleed-eltantawy.com` or `dashboard.waleed-eltantawy.com`.

### 1.75 Custom PWA Install Prompt & Live Menu-Update Reload Notification (2026-12-30)

- **Custom PWA Install Prompt (`menu-web/src/components/PwaInstallPrompt.tsx`, `PwaInstallPrompt.test.tsx`, `menu-web/src/pwa.ts`, `menu-web/src/styles.css`):**
  - Added `isIosSafari()` in `pwa.ts` and a branded floating `PwaInstallPrompt` banner shown after ~2.2s (hidden in standalone PWA mode and dismissed for the current session via `sessionStorage`).
  - Supports 1-tap install via `beforeinstallprompt` on Android/Chrome/Edge and a localized Safari *"Share → Add to Home Screen"* guide on iPhone/iPad, lifting cleanly above the mobile Floating Cart Bar when items are in the cart.
- **Lightweight Menu Version Endpoint & Live Reload Notification (`api-server/src/routes/public.routes.ts`, `menu-web/src/App.tsx`, `menu-web/src/styles.css`):**
  - Added `GET /api/public/:slug/version` (`Cache-Control: no-store`) returning `{ version }` from the existing cached `MenuPublication.cacheVersion` lookup.
  - Wired `App.tsx` to poll `/version` every 60s while the tab is visible (plus on tab return) and display a floating `.menu-update-banner` pill (*"تم تحديث المنيو والأسعار — تحديث الآن"*) that refreshes React Query data in-place without losing the customer's cart or scroll position.

### 1.76 Dashboard Notification Center, Live Toasts, Sound Chime & Real Browser Notifications (2026-12-30)

- **RBAC-Filtered Unified Notifications API (`api-server/src/routes/dashboard.routes.ts`, `dashboard-web/src/demo/demoSandbox.ts`):**
  - Extended `GET /api/dashboard/notifications` to return a unified newest-first `events` feed (up to 15 items) across new Orders (`orders: view`), new Customer Feedback/Comments (`feedback: view`), and teammates' AuditLog edits (`audit_logs: view`, excluding `actorId === user._id`), with matching demo sandbox support.
- **Header Notification Center, Sound Chime & OS Desktop Notifications (`dashboard-web/src/components/NotificationCenter.tsx`, `DashboardLayout.tsx`, `utils/notifications.ts`, `utils/notifications.test.ts`, `crud.css`):**
  - Added `NotificationCenter` bell icon + unread badge + RTL dropdown in the sticky dashboard header with **"تحديد الكل كمقروء"**, persisted **الصوت** (zero-asset Web Audio API 2-note order chime / soft single bell) and **تفعيل إشعارات المتصفح** (native `window.Notification` API with click-to-focus + navigation) toggles, and click-to-navigate event rows (`/orders`, `/feedback`, `/audit-logs`) with Arabic relative timestamps.
  - Updated `DashboardLayout.tsx` to poll every 25s (and keep polling in the background when Browser Alerts are enabled) and trigger live `sonner` toasts, chimes, and OS notifications for newly arriving events after initial mount.

### 1.77 Elevated High-Contrast PWA Install Banner with Animated Gold Light Border (2026-12-30)

- **Visual Polish (`menu-web/src/components/PwaInstallPrompt.tsx`, `menu-web/src/styles.css`):**
  - Replaced the flat white/dark surface with a high-contrast deep brand gradient (`--brand-darker → --brand-deep → --brand`), gold kicker (`تطبيق المنيو`), and a `2px` animated rotating `conic-gradient` gold light border (`@property --pwa-border-angle`) with warm outer glow so the banner pops cleanly off both Light and Dark category cards.
  - Added a springy upward scale-bounce entrance (`pwa-prompt-in`), a periodic light sheen across the gold **تثبيت** CTA button (respecting `prefers-reduced-motion: reduce`), and moved the `×` dismiss button to the top-end corner for cleaner mobile text wrapping.

### 1.78 Inverted High-Contrast PWA Install Banner for Dark Mode (2026-12-30)

- **Inverted Theme Contrast (`menu-web/src/styles.css`):**
  - Styled `[data-theme="dark"] .pwa-install-banner` as a crisp light ivory/cream card (`#ffffff → --cream`) with deep brand ink, brand CTA button, and bright rotating gold/white border so the banner pops unmistakably in Dark Mode just as the dark brand banner pops in Light Mode.

### 1.79 GPU-Composited PWA Animations, Above-Header Inverted Update Pill & Design-Skills Audit Polish (2026-12-30)

- **Smooth 60fps GPU Animations (`menu-web/src/styles.css`, `menu-web/src/components/PwaInstallPrompt.tsx`):**
  - Replaced the main-thread `@property --pwa-border-angle` paint animation with a GPU-composited `.pwa-install-banner::before` rotating disc (`transform: rotate(360deg)` + `will-change: transform`) and switched `.pwa-install-btn::after` to `translate3d`/`opacity` to eliminate mobile sheen lag.
  - Removed the redundant `"تطبيق المنيو"` kicker, added `text-wrap: balance` on the title, and enlarged `.pwa-install-close` to `30×30px`.
- **Above-Header Inverted Live Update Pill (`menu-web/src/styles.css`):**
  - Moved `.menu-update-banner` above the sticky header (`top: max(10px, env(safe-area-inset-top))`, `z-index: 65`) with inverted Light/Dark contrast, top-down `pwa-update-in` entrance, explicit hover/active states, and `prefers-reduced-motion: reduce` support.
- **Dashboard Notification Center Design-Guidelines Polish (`dashboard-web/src/components/NotificationCenter.tsx`, `dashboard-web/src/crud.css`):**
  - Added `overscroll-behavior: contain` on `.notif-list`, `font-variant-numeric: tabular-nums` on `.notif-bell-badge`, `dateTime` on `<time>`, 2-line clamping on `.notif-item-copy small`, GPU popover entrance (`notif-popover-in` with reduced-motion guard), and explicit `:focus-visible` focus rings.

### 1.80 Per-Item Read State in Dashboard Notification Center (2026-12-30)

- **Individual Notification Read Tracking (`dashboard-web/src/components/NotificationCenter.tsx`, `dashboard-web/src/components/DashboardLayout.tsx`):**
  - Added `bellReadIds` (capped to the latest 100 IDs in `localStorage["dashboard-seen-v1"]`) and `onMarkOneRead` so clicking a single notification marks only that item as read while keeping other unread notifications highlighted; **"تحديد الكل كمقروء"** continues marking all current notifications as read via the `bell` timestamp.

### 1.81 Per-Section & Full Reset Controls on Identity Page (2026-12-30)

- **Granular Section Reset (`dashboard-web/src/pages/BrandingPage.tsx`, `dashboard-web/src/identity.css`):**
  - Added an **«استعادة الافتراضي»** button inside every Identity section header (`navbar`, `hero`, `colors`, `display`, `footer`, `landing`) alongside the page-level **«استعادة الكل للافتراضي»** button.
  - Wired all reset actions through a section-aware `ConfirmDialog` (`RESET_SECTION_META`) that fetches `/dashboard/branding/defaults` (with `defaultBranding` fallback) and restores only the chosen section's fields (or all sections for `"all"`) into the form for live preview before saving.

### 1.82 Hierarchical Notifications, Click-to-Focus Entities, Catalog-Only Menu Version, Confirmed Revenue KPI & Dark Chart Hover Fixes (2026-12-31)

- **Hierarchical Team Notifications & Read-State Race Fix (`api-server/src/routes/dashboard.routes.ts`, `dashboard-web/src/components/DashboardLayout.tsx`, `NotificationCenter.tsx`, `demoSandbox.ts`):**
  - Fixed `AuditLog` query fields in `GET /api/dashboard/notifications` (`userId: { $ne: user._id }` and `entity`) so users never receive notifications for their own edits, and added role hierarchy excluding `actorRole: "owner"` for non-Owner staff.
  - Switched all `setSeenState` updates in `DashboardLayout.tsx` to atomic functional updaters (capacity 200 `bellReadIds`) so navigating immediately after clicking a notification never overwrites or reverts its read state.
- **Click-to-Focus Across All Notification Entities (`dashboard-web/src/App.tsx`, `NotificationCenter.tsx`, `DashboardLayout.tsx`, `OrdersPage.tsx`, `FeedbackPage.tsx`, `AuditLogsPage.tsx`, `utils/notifications.ts`, `crud.css`):**
  - Attached `entityId` on all notification events (orders, feedback, audit logs) and wired `focusEntityId` across the bell dropdown, live toasts, and OS browser notifications to navigate, clear blocking filters, auto-expand details, scroll smoothly, and pulse-highlight the target item (`.is-highlighted`).
- **Confirmed Orders Revenue KPI & Sticky Order Error Fix (`dashboard-web/src/pages/OrdersPage.tsx`, `crud.css`):**
  - Added a dedicated **«أرباح الطلبات المؤكدة»** KPI card at the top of `/orders` showing total confirmed EGP revenue and confirmed order count.
  - Reset `status` mutation error state on successful updates, `409 Conflict` auto-refresh, and **«تحديث الطلبات»** clicks, plus added a dismiss `×` button (`.page-error-dismissible`) on the inline error banner.
- **Catalog-Only Menu Update Notification (`api-server/src/models.ts`, `menu-cache.ts`, `routes/public.routes.ts`, `routes/dashboard.routes.ts`):**
  - Added `MenuPublication.catalogVersion` incremented only when Categories or Products are created, edited, deleted, restored, duplicated, or bulk-imported, and updated `GET /api/public/:slug/version` to track `catalogVersion` so order confirmations and non-catalog edits do not pop the customer reload banner.
- **Dark Mode Recharts Hover Contrast (`dashboard-web/src/crud.css`, `dashboard-web/src/pages/FeedbackPage.tsx`):**
  - Fixed Dark Mode `.recharts-tooltip-label`, `.recharts-tooltip-item*`, `.recharts-tooltip-cursor`, and `.recharts-active-dot circle` colors and replaced the hardcoded `#f2f7f5` bar hover fill in `FeedbackPage.tsx`.

### 1.83 Notification Center Bug Fixes (Initial Load Flood, Alert Read Sync & Filter-Aware Scroll) (2026-12-31)

- **Prevent Initial-Load Alert Flood & Preference Re-Triggers (`dashboard-web/src/components/NotificationCenter.tsx`, `DashboardLayout.tsx`):**
  - Gated `knownIdsRef` baseline seeding on `isLoaded={Boolean(notificationsQuery.data)}` so refreshing the dashboard no longer fires fake new-notification toasts, chimes, or OS alerts for existing history.
  - Wired `onMarkOneRead` on live toast action and OS desktop notification clicks, and stored `soundEnabled`/`desktopEnabled` in refs so toggling preferences never re-runs the incoming-events effect.
- **Filter-Aware Focus Scroll & Self-Audit Hardening (`dashboard-web/src/pages/FeedbackPage.tsx`, `AuditLogsPage.tsx`, `api-server/src/routes/dashboard.routes.ts`):**
  - Fixed `FeedbackPage.tsx` and `AuditLogsPage.tsx` to clear active filters first and wait for unfiltered data before scrolling/highlighting and clearing `focus*Id`.
  - Added `actorEmail: { $ne: user.email }` alongside `userId: { $ne: user._id }` in `GET /api/dashboard/notifications` and added Arabic labels for `duplicate`, `disable`, and `enable` audit actions.

### 1.84 Fix Notification Click-to-Scroll Cleanup Race & Sticky Header Margin (2026-12-31)

- **Reliable Scroll-to-Entity (`dashboard-web/src/pages/OrdersPage.tsx`, `FeedbackPage.tsx`, `AuditLogsPage.tsx`, `crud.css`):**
  - Split the scroll and highlight-clear timers out of the `focus*Id` effect into a dedicated `useEffect` keyed on `highlighted*Id` (with double `requestAnimationFrame` + `220ms` retry) so calling `onFocus*Handled()` no longer cancels the scroll timer on cleanup.
  - Added `scroll-margin-top: 96px` on `[data-order-id]`, `[data-feedback-id]`, and `[data-audit-id]` so the sticky dashboard header never overlaps the scrolled-to card.

### 1.85 Paginated Orders Table, Order Detail Modal with Customer Verification & Public Menu Feedback Prompts (2026-12-31)

- **Backend Customer Serialization (`api-server/src/routes/dashboard-order.routes.ts`, `dashboard-web/src/demo/demoSandbox.ts`):**
  - Included `customer` (`orderType`, `name`, `phone`, `address`) in `serializeDashboardOrder` on `GET /api/dashboard/orders` and `PATCH /api/dashboard/orders/:id/status`, and added realistic Arabic customer verification data to demo orders.
- **Paginated Orders Table & Portaled Order Detail Modal (`dashboard-web/src/pages/OrdersPage.tsx`, `OrdersPage.test.tsx`, `components/OrderDetailModal.tsx`, `crud.css`):**
  - Replaced stacked order cards with a semantic paginated table (`TablePagination`, 15 orders/page) showing unbroken `#ORD-...` references, customer name/phone/delivery-type/address, first item + `+N` count, total, single-line status pill, and quick View/Confirm/Cancel actions, with responsive 2-column mobile cards and search across customer name/phone/address.
  - Added portaled `OrderDetailModal` (`.overlay.order-detail-overlay` + `.order-detail-dialog`, `Escape`/backdrop close, `overscroll-behavior: contain`) showing the full **بيانات العميل والتحقق** card (with 1-tap WhatsApp & `tel:` links), full itemized breakdown, financial summary, and live Confirm/Cancel controls; clicking any order notification now jumps to its page, highlights its row, and opens `OrderDetailModal` directly.
- **Public Menu Feedback Discovery Prompts (`menu-web/src/App.tsx`, `components/Footer.tsx`, `components/FeedbackSection.tsx`, `styles.css`):**
  - Added `id="feedback"` with sticky-header `scroll-margin-top` on `FeedbackSection`, a compact `.menu-feedback-invite` card above the footer on `/menu` and desktop product pages, and a subtle `.footer-feedback-link` pill in `Footer.tsx` that navigates to `/` and smoothly scrolls to `#feedback` (auto-hidden when `showReviews` is disabled).

### 1.86 Fix Light-Mode Orders Table Total Contrast (2026-12-31)

- **CSS Selector Fix (`dashboard-web/src/crud.css`):**
  - Restored the `html[data-theme="dark"]` scope on `.orders-cell-total strong { color: #f3d29e; }` so Light Mode renders order totals in high-contrast `#103f3e` instead of pale gold.

### 1.87 Collapsible Desktop Icon-Rail Sidebar with Floating Outer-Border Arrow Toggle (2026-12-31)

- **Desktop Icon-Rail Sidebar (`dashboard-web/src/components/DashboardLayout.tsx`, `dashboard-web/src/crud.css`):**
  - Added a small `26×26px` circular `.sidebar-collapse-btn` anchored outside the sidebar's left border (`left: -13px; top: 34px`, desktop-only `> 900px`) with a rotating `ChevronRight` arrow, Light/Dark styling, and `localStorage["dashboard-sidebar-collapsed-v1"]` persistence.
  - Added `.app.sidebar-collapsed` shrinking the sidebar from `260px` to `76px` while keeping all navigation icons directly clickable (with `title`/`aria-label`), compact corner notification badges/dots, subtle group dividers, centered brand logo, and stacked user avatar + logout icon.

### 1.88 Interactive Menu Spotlight Tour, Strict Local-Region Analytics, Default Today Filters, Refresh Controls, WCAG Contrast Polish, Branded PDF/Excel Exports & Audit Arabic Localization (2027-01-01)

- **First-Time Interactive Menu Spotlight Tour (`menu-web/src/components/MenuTour.tsx`, `ProductModal.tsx`, `App.tsx`, `styles.css`):**
  - Added a 7-step first-visit spotlight tour on `/menu` (persisted via `localStorage["waleed-menu-tour-v1"]`) with darkened backdrop, glowing gold cutout (`data-tour-theme` avoiding `[data-theme]` solid-page fill), Next/Back/Skip controls, keyboard navigation, smooth scroll-to-top on completion, and a `?` replay trigger + 1-tap Share Menu button in the menu toolbar.
  - Highlights Categories, Search & Smart Filters, Grid/List View, Cart & WhatsApp Ordering, Share Full Menu, Share Any Product (automatically opens the first visible product in `tourPreview` modal mode without animation delay/focus trap, spotlights `[data-tour="product-share"]` via `MutationObserver`, and closes the preview when stepping away), and the Feedback invite.
  - Wrapped `.category-heading` cleanly on mobile (`<= 640px`) so the title/subtitle stay full-width and unclipped while `.category-heading-actions` keeps its original order flexed to the left in both AR and EN.
- **Strict Local-Region Analytics (`api-server/src/geo-region.ts`, `models.ts`, `routes/public-insights.routes.ts`, `routes/dashboard-insights.routes.ts`, `tests/insights-and-feedback.test.ts`, `dashboard-web/src/pages/AnalyticsPage.tsx`):**
  - Added `classifyVisitorRegion` using Cloudflare/Vercel geo headers (`cf-ipcountry`, `cf-iplatitude`/`cf-iplongitude` Haversine `<= 75 km` from El-Manzalah `31.1581, 31.9369`, plus Dakahlia/Damietta/Port Said/nearby city tokens) to record only local-region events (`geoScope: "local"`), returning `202 { recorded: false, reason: "outside_region" }` for outside traffic, and added a local-scope info banner in `AnalyticsPage.tsx`.
- **Default "Today" Period Filters & Server-Side Order Date Filtering (`api-server/src/routes/dashboard-order.routes.ts`, `dashboard-web/src/demo/demoSandbox.ts`, `pages/OrdersPage.tsx`, `OrdersPage.test.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `AuditLogsPage.tsx`):**
  - Added `from`/`to` calendar filtering to `GET /api/dashboard/orders` (and `demoSandbox.ts`) and mounted `<PeriodFilter>` defaulting to **اليوم (Today)** on `OrdersPage` (auto-expanding to `all` when jumping from a notification to an older order).
  - Switched `AnalyticsPage`, `FeedbackPage`, and `AuditLogsPage` default active filter to **اليوم (Today)** while keeping Week/Month/Year/Custom/All presets available and leaving `OverviewPage` unchanged.
- **In-Page Refresh Data Buttons & Branded PDF/Excel Report Exports (`dashboard-web/src/components/RefreshButton.tsx`, `ExportReportMenu.tsx`, `utils/exportReports.ts`, all dynamic dashboard pages):**
  - Added a unified `<RefreshButton />` (with spinning state during `isFetching`) and `<ExportReportMenu />` across Overview, Orders, Analytics, Feedback, Products, Categories, Locations, Offers, Staff, Roles, and Audit Logs.
  - Built zero-dependency Arabic RTL print-ready A4 PDF reports (branded header, logo, period pill, KPI cards, repeated-header striped tables, footer) and styled RTL Excel workbooks (`.xls` with UTF-8 BOM, `<x:DisplayRightToLeft/>`, branded banner, KPI summary block, teal headers, zebra rows, numeric formatting).
- **Dashboard Light & Dark Mode Contrast Polish & Audit Log Arabic Localization (`dashboard-web/src/styles.css`, `crud.css`, `auditFormat.ts`, `pages/AuditLogsPage.tsx`):**
  - Elevated Light Mode (`#eef3f1` canvas, `#cbd9d4` borders, `#455c59` muted ink, `#8a561c` eyebrows) and Dark Mode (`#071211` canvas, `#122827` cards, `#2b5450` borders, `#f1f8f6` / `#b8d0ca` ink) contrast to WCAG AA+.
  - Added `feedback: "آراء العملاء"` badge mapping in `AuditLogsPage.tsx` and translated guest-review approval/hide, bulk menu import summaries, working-hours/delivery summaries, and raw camelCase keys (`approvedForPublic`, `mode`, `categoriesCreated`, `productsCreated`, `productsUpdated`, `productsSkipped`, etc.) into plain Arabic in `auditFormat.ts`.

### 1.89 Unified Dashboard Page-Header Action Button Sizing (2027-01-01)

- **Consistent Header Action Row (`dashboard-web/src/crud.css`):**
  - Standardized all buttons inside `.title .page-title-actions` and `.title .resource-title-actions` (`+ إضافة منتج`, `+ إضافة قسم`, `+ إضافة فرع`, `استيراد منيو`, `تحديث البيانات`, and `تصدير تقرير`) to a uniform `44px` height, `0 16px` padding, `13.5px` font size, and `12px` border-radius so primary and secondary controls align evenly across all viewports.

### 1.90 Mobile Dashboard Page Headers, QR Switcher Grid & Identity Section Reset Alignment (2027-01-01)

- **Mobile Page-Header Stacking (`dashboard-web/src/crud.css`):**
  - Stacked `.title` vertically below `768px` (`flex-direction: column; align-items: stretch; gap: 12px`) so page titles stay full-width and uncrushed on row 1, action buttons wrap cleanly on row 2 in uniform `40px` single-line pills (including Branding's `استعادة الكل للافتراضي`), and `.auto-publish-pill` remains a compact `fit-content` pill.
- **Full-Width Mobile QR Target Switcher (`dashboard-web/src/crud.css`):**
  - Converted `.qr-target-bar` below `640px` into a single-column full-width grid (`minmax(0, 1fr)`) with centered `100%`-width `.qr-target-btn` buttons.
- **Identity Section Reset Button Alignment (`dashboard-web/src/identity.css`):**
  - Added `margin-inline-start: auto` on `.identity-section-reset` so **استعادة الافتراضي** stays anchored on the left side of the section header even when wrapping on narrow screens.

### 1.91 Balanced Feedback Form Copy & Placeholders (2027-01-01)

- **Welcoming Bilingual Feedback Prompts (`menu-web/src/components/FeedbackSection.tsx`):**
  - Updated the Arabic & English feedback intro text, comment textarea placeholder (`شاركنا ما أعجبك، اقتراحك، أو أي ملاحظة لتحسين تجربتك…`), and optional contact hint so guests are encouraged to share positive experiences alongside suggestions and improvement notes.

### 1.92 Remove Analytics Local-Scope Banner (2027-01-01)

- **Cleaner Analytics Header (`dashboard-web/src/pages/AnalyticsPage.tsx`):**
  - Removed the `.analytics-scope-banner` info box from `AnalyticsPage.tsx` (while keeping server-side strict local-region filtering active in `api-server/src/geo-region.ts`) and pruned the unused `MapPin`/`RefreshCw` imports.

### 1.93 Filter-Adaptive Chart X-Axis (Hours / Days / Months) & Hourly Analytics Buckets (2027-01-01)

- **Hourly Analytics Persistence (`api-server/src/models.ts`, `routes/public-insights.routes.ts`, `routes/dashboard-insights.routes.ts`):**
  - Added `AnalyticsHourlyBucket` (`{ tenantId, bucketDate, hour, type, geoScope, count }`) populated in Cairo local time (`Africa/Cairo`, `0..23`) alongside daily `AnalyticsBucket` writes, and returned a 24-hour `hourlySeries` array on single-day (`from === to`) analytics queries.
- **Full-Calendar Adaptive Chart Axis (`dashboard-web/src/dateRange.ts`, `dateRange.test.ts`, `types.ts`, `demo/demoSandbox.ts`, `pages/AnalyticsPage.tsx`, `pages/OverviewPage.tsx`):**
  - Upgraded `aggregateSeries` to fill complete calendar slots matching the active filter: 24 hours (`12 ص`…`11 م`) for a single day, every weekday + date (`السبت 1/1`…) for week spans (`2–10` days), every calendar day (`1 يناير`…) for month spans (`11–62` days), and all 12 Arabic months (`يناير`…`ديسمبر`) for year spans (`> 62` days), with `interval="preserveStartEnd"` / `minTickGap={16}` on Recharts `<XAxis>` and hourly demo data in `demoSandbox.ts`.

### 1.94 Uniform 2-Hour Chart Ticks & Legacy Hourly Note (2027-01-01)

- **Symmetrical Hourly Axis (`dashboard-web/src/pages/AnalyticsPage.tsx`, `pages/OverviewPage.tsx`):**
  - Set explicit even 2-hour `<XAxis ticks>` (`12 ص`, `2 ص`, `4 ص`, …, `10 م`) when `granularity === "hour"` so tick spacing is uniform and `"10 م"` is never dropped.
  - Added a subtle Arabic note on `AnalyticsPage.tsx` when a single day's hourly bucket sum is lower than its daily total (for events recorded prior to enabling `AnalyticsHourlyBucket`).

### 1.95 Unified Icon-Backed Empty States & Mobile Settings Header Polish (2027-01-01)

- **Reusable Dashboard Empty States (`dashboard-web/src/components/EmptyState.tsx`, `crud.css`, `OrdersPage.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `AuditLogsPage.tsx`, `OffersPage.tsx`, `ResourcesPage.tsx`, `OverviewPage.tsx`, `RolesPage.tsx`):**
  - Added a Light/Dark-mode `EmptyState` component with semantic icon badges (`ShoppingBag`, `Search`, `Activity`, `Sparkles`, `MessageSquareHeart`, `MessageSquare`, `ClipboardList`, `Tag`, `CakeSlice`, `Layers3`, `MapPin`, `ShieldCheck`), clear Arabic titles & guidance descriptions, and contextual reset/quick-add buttons across all dashboard pages.
- **Mobile Header & Settings Card Polish (`dashboard-web/src/crud.css`):**
  - Aligned `.title > button` (`استعادة الكل للافتراضي`) to the left on mobile (`align-self: flex-end`).
  - Fixed `.settings-card-head` on mobile (`<= 640px`) so `.tag-pill` (`التوصيل متاح الآن`) stays single-line at the top-left (`order: -1; align-self: flex-end; white-space: nowrap`) and `.audit-actor` aligns its icon cleanly to the top (`align-items: flex-start`).

### 1.96 Stretch Analytics Empty State to Full Card Height (2027-01-01)

- **Balanced Analytics Cards (`dashboard-web/src/crud.css`):**
  - Made `.insights-grid > .order-card` a flex column and gave `.insights-grid .empty-state-box` `flex: 1` so empty Analytics cards fill their stretched height and vertically center their icon and copy next to populated sibling cards.

---

## 2. Key File Map

| Area | Key Files |
| --- | --- |
| **API Models, Storage & Pricing** | `api-server/src/models.ts`, `api-server/src/config.ts`, `api-server/src/concurrency.ts`, `api-server/src/geo-region.ts`, `api-server/src/menu-cache.ts`, `api-server/src/permissions.ts`, `api-server/src/branding-defaults.ts`, `api-server/src/cloudflare-storage.ts`, `api-server/src/media-cleanup.ts`, `api-server/src/slug.ts`, `api-server/src/working-hours.ts`, `api-server/src/product-badges.ts`, `api-server/src/seed-cafe-menu.ts`, `api-server/src/middleware/csrf.ts`, `api-server/src/middleware/rate-limit-ip.ts`, `api-server/src/order-pricing.ts`, `api-server/src/offer-pricing.ts`, `api-server/src/audit.ts` |
| **API Routes** | `api-server/src/routes/public.routes.ts`, `public-order.routes.ts`, `public-insights.routes.ts`, `dashboard.routes.ts`, `dashboard-upload.routes.ts`, `dashboard-order.routes.ts`, `dashboard-roles.routes.ts`, `dashboard-staff.routes.ts`, `dashboard-audit.routes.ts`, `dashboard-insights.routes.ts`, `dashboard-offer.routes.ts`, `auth.routes.ts` |
| **API Tests** | `api-server/tests/contracts.test.ts`, `concurrency.test.ts`, `menu-cache.test.ts`, `ordering-settings.test.ts`, `orders.test.ts`, `working-hours.test.ts`, `product-badges.test.ts`, `staff-and-audit.test.ts`, `roles-and-branding.test.ts`, `insights-and-feedback.test.ts`, `offers.test.ts`, `uploads.test.ts`, `security-hardening.test.ts` |
| **Dashboard Pages & Components** | `dashboard-web/wrangler.jsonc`, `dashboard-web/worker.js`, `dashboard-web/public/_headers`, `dashboard-web/src/pages/OrdersPage.tsx`, `OrderingSettingsPage.tsx`, `OffersPage.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `StaffPage.tsx`, `RolesPage.tsx`, `AuditLogsPage.tsx`, `BrandingPage.tsx`, `QrPage.tsx`, `ResourcesPage.tsx`, `ChangePasswordPage.tsx`, `AccountPage.tsx`, `components/DashboardLayout.tsx`, `components/DashboardErrorBoundary.tsx`, `components/DeliveryTimingCard.tsx`, `components/NotificationCenter.tsx`, `components/OrderDetailModal.tsx`, `components/EmptyState.tsx`, `components/ExportReportMenu.tsx`, `components/RefreshButton.tsx`, `components/BrandLoader.tsx`, `components/PeriodFilter.tsx`, `components/ScrollToTop.tsx`, `components/CreateResourceModal.tsx`, `components/ResourceDetailModal.tsx`, `components/BulkImportModal.tsx`, `components/TablePagination.tsx`, `components/ImageUploadField.tsx`, `components/ChartHost.tsx`, `components/PageTitle.tsx`, `routing.ts`, `permissions.ts`, `dateRange.ts`, `pwa.ts`, `demo/demoSandbox.ts`, `utils/exportReports.ts`, `utils/imageOptimize.ts`, `utils/menuTextParser.ts`, `utils/notifications.ts`, `utils/themeColors.ts`, `api/client.ts`, `api/errors.ts`, `resourceFilter.ts`, `auditFormat.ts`, `crud.css`, `identity.css`, `public/manifest.webmanifest` |
| **Dashboard Tests** | `dashboard-web/src/app.test.ts`, `api/errors.test.ts`, `auditFormat.test.ts`, `dateRange.test.ts`, `demo/demoSandbox.test.ts`, `resourceFilter.test.ts`, `components/TablePagination.test.tsx`, `utils/menuTextParser.test.ts`, `utils/notifications.test.ts`, `pages/OrdersPage.test.tsx`, `pages/PhaseA.test.tsx`, `pages/PhaseB.test.tsx`, `pages/PhaseC.test.tsx` |
| **Menu Components & Logic** | `menu-web/wrangler.jsonc`, `menu-web/worker.js`, `menu-web/public/_headers`, `menu-web/public/sw.js`, `menu-web/middleware.js`, `menu-web/api/og.js`, `menu-web/api/_og-render.js`, `menu-web/vercel.json`, `menu-web/src/cart.ts`, `quantity.ts`, `insights.ts`, `productSearch.ts`, `recommendations.ts`, `workingHours.ts`, `seo.ts`, `pwa.ts`, `scrollLock.ts`, `themeColors.ts`, `utils.ts`, `hooks/useFocusTrap.ts`, `components/SmartImage.tsx`, `components/MenuErrorBoundary.tsx`, `components/LandingPage.tsx`, `components/FilterModal.tsx`, `components/ProductSkeleton.tsx`, `components/PwaInstallPrompt.tsx`, `components/CartDrawer.tsx`, `CategorySidebar.tsx`, `ClosedFloatingBadge.tsx`, `Locations.tsx`, `ProductCard.tsx`, `ProductModal.tsx`, `OffersBanner.tsx`, `ScrollReveal.tsx`, `FeedbackSection.tsx`, `Footer.tsx`, `MenuSkeleton.tsx`, `QuantityStepper.tsx`, `styles.css`, `public/manifest.webmanifest`, `public/robots.txt`, `public/sitemap.xml` |
| **Menu Tests** | `menu-web/src/app.test.ts`, `og.test.ts`, `cart.test.ts`, `quantity.test.ts`, `insights.test.ts`, `productSearch.test.ts`, `themeColors.test.ts`, `workingHours.test.ts`, `seo.test.ts`, `pwa.test.ts`, `scrollLock.test.ts`, `components/CartDrawer.test.tsx`, `components/PwaInstallPrompt.test.tsx`, `Locations.test.tsx`, `MenuSkeleton.test.tsx`, `ProductCard.test.tsx`, `FeedbackSection.test.tsx`, `Footer.test.tsx`, `OffersBanner.test.tsx`, `ProductModal.test.tsx` |
| **Workspace Docs & Skills** | `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`, `docs/antigravity-final-handoff.md`, `docs/production-deployment-guide.md`, `.agents/skills/handoff-commit-push/SKILL.md` |

---

## 3. Verification History (not rerun for this commit)

Tests and builds were intentionally skipped during this handoff commit (per `/handoff-commit-push`). Latest previously observed verification results (`2026-12-27` earlier in this session, plus `2026-12-26` full suites):

| App | Tests | Build |
| --- | --- | --- |
| `menu-web` | Targeted `app.test.ts`: 7/7 passed (`2027-01-01`, earlier in session); `Footer.test.tsx` + `FeedbackSection.test.tsx`: 6/6 passed (`2026-12-31`); prior full suite 18 files / 87 tests passed (`2026-12-26`) | `tsc -b && vite build` passed (`2027-01-01`, earlier in session) |
| `dashboard-web` | Targeted `OrdersPage.test.tsx` + `dateRange.test.ts`: 5/5 passed, `auditFormat.test.ts`: 4/4 passed (`2027-01-01`, earlier in session); prior suite 9/10 files / 30/31 tests passed (`PhaseC.test.tsx` pre-existing offers query key mismatch, `2026-12-26`) | `tsc -b && vite build` passed (`2027-01-01`, earlier in session) |
| `api-server` | Targeted `insights-and-feedback.test.ts` + `orders.test.ts`: 26/26 passed (`2027-01-01`, earlier in session); prior full suite 13 files / 93 tests passed (`2026-12-27`) | `npm run build --prefix api-server` (`tsc`) passed (`2027-01-01`, earlier in session) |
| Browser verification | Live Mobile (`360×800`, `390×844`) & Desktop (`1440×900`) compact/expanded header, modal spacing, 2-col List view, Landing grid lock & Product Page photo fill checks on `5173` (`2026-12-25`); 4 Playwright runs passed in `c2a5169` | Local dev servers; no live writes |

`npm audit fix` updated the root development tooling; its last output reported zero vulnerabilities. No production database seed, live order, live feedback submission, or authenticated R2 write was performed in this handoff.

---

## 4. Constraints & Guidelines for Future Agents

1. **Never run `npm run seed`** against any existing or production database.
2. **Preserve core invariants:**
   - Two-decimal `kg` support (`0.01..1000`, `+/- 0.1 kg`) and whole-number `piece` quantities.
   - Server-side pricing authority in `order-pricing.ts` and `offer-pricing.ts` (never trust client totals).
   - Order checkout retry idempotency via `{ tenantId, attemptId }`.
   - Never label WhatsApp checkout clicks as confirmed sales.
   - Keep `extraGroups` / `variantGroups` index ordering consistent across `ProductModal.tsx`, `CartDrawer.tsx`, `order-pricing.ts`, and `offer-pricing.ts` (`[...variantGroups, ...extraGroups]`), with `variantGroups` priced per product unit and `extraGroups` priced independently (`extraPrice × extraQty`).
   - Keep Arabic (RTL) + English (LTR), light + dark themes, and mobile responsiveness working across all screens.
   - Use `react-icons` (`react-icons/lu`, `react-icons/fa6`) for any new icons.
3. **Environment notes (Windows):**
   - PowerShell 5.1 does not support `&&`; chain commands with `; if ($LASTEXITCODE -eq 0) { ... }`.
   - `error-handler.ts` masks 400 error messages in production; catch `OrderValidationError` explicitly in route handlers when returning user-facing 400 validation errors.
