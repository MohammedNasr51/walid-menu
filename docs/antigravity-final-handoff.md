# Waleed Digital Menu — Final Implementation & Agent Handoff

- **Last Updated:** 2026-12-03
- **Repository:** `https://github.com/MohammedNasr51/waled-menu.git` (`main`, last pushed commit `fc56d5d`)
- **Workspace Path:** `E:\work_project\Menu\waleed-digital-menu`
- **Workspace Scope:** Unified across all three apps (`api-server/`, `dashboard-web/`, `menu-web/`). The earlier parallel Codex/Antigravity ownership split in `docs/antigravity-manager-roadmap.md` is complete; future agents may work across all three apps while preserving the contracts below.

---

## 0. Live Deployment, Infrastructure & Current Handoff State

### Live Environments
- **API Server (Deno Deploy):** `https://walid-menu.mohamednasr.deno.net` (API base `/api`, health check `/api/health`)
- **Public Menu (Vercel):** `https://walid-menu.vercel.app` (restaurant route `/waleed-eltantawy`)
- **Dashboard (Vercel):** `https://walid-menu-dashboard.vercel.app`
- **Database:** MongoDB Atlas (ensure `MONGODB_URI` targets `/waleed_menu` explicitly)
- **Image Storage (Cloudflare R2 — active & provisioned):**
  - Account ID: `c63cf7cf777999213f66bd6c220a66d7`
  - Bucket: `waleed-menu-media` (Region: `EEUR`, Storage Class: `Standard`)
  - Public Managed Domain (`r2.dev`): `https://pub-8d12f597aea448e7a0f0d5c6699ffdab.r2.dev`
  - Live `PUT` + `DELETE` smoke test verified via Cloudflare MCP.

### Critical Deployment Env Vars (never commit secrets)
- **Vercel (`menu-web` & `dashboard-web`):** `VITE_API_URL=https://walid-menu.mohamednasr.deno.net/api` (must end with `/api`).
- **Deno Deploy (`api-server`):**
  - `CLIENT_ORIGINS=https://walid-menu.vercel.app,https://walid-menu-dashboard.vercel.app` (strictly HTTPS, comma-separated, no trailing slashes or quotes)
  - `CF_ACCOUNT_ID=c63cf7cf777999213f66bd6c220a66d7`
  - `CF_R2_BUCKET=waleed-menu-media`
  - `CF_R2_PUBLIC_URL=https://pub-8d12f597aea448e7a0f0d5c6699ffdab.r2.dev`
  - `CF_R2_API_TOKEN=<Cloudflare API Token with Account -> Workers R2 Storage -> Edit>` (**Bearer REST API token**, NOT an R2 S3 Access Key/Secret)

### Exact State at Handoff (What to Do Next in a New Chat)
1. **All R2 upload/cleanup, feedback contact, mobile UX, HD photo spotlight, and cart error polish changes are verified and pushed to `origin/main`** so Deno Deploy and Vercel auto-deploy the latest update.
2. **Ensure Deno Deploy env vars are saved:** Confirm the 4 `CF_*` env vars above (`CF_ACCOUNT_ID`, `CF_R2_BUCKET`, `CF_R2_PUBLIC_URL`, `CF_R2_API_TOKEN`) are configured in Deno Deploy so live R2 uploads and automatic R2 image deletions work in production.
3. **Recommended Next Roadmap (OWASP Security, Performance & UX Sprints):**
   - **Sprint 1 — Loading-Time & Quick Wins:** Remove `cache: "no-store"` in `menu-web/src/App.tsx` + add `localStorage` SWR hydration; replace render-blocking CSS `@import` Google Fonts with `<link rel="preconnect">` + `<link rel="stylesheet">`; add client-side HD WebP optimization (max `1600px` / `quality: 0.86`) in `ImageUploadField.tsx` before R2 upload; add CSP/HSTS/X-Frame-Options/nosniff headers in `menu-web/vercel.json` & `dashboard-web/vercel.json`.
   - **Sprint 2 — OWASP Security Hardening:** Enforce `Origin` + custom header (`X-Requested-With`) CSRF protection on cross-site `SameSite=None` authenticated mutations; add strict `.strict()` Zod schemas & `ObjectId.isValid` guards on generic CRUD routes in `dashboard.routes.ts`; add rate limits on `POST /uploads/image` and `POST /auth/change-password`; paginate `GET /dashboard/orders`; reduce global JSON body limit to `256kb`; prune unused frontend packages (`lucide-react`, `i18next`, `react-i18next`, `react-router-dom`, `react-hook-form`).
   - **Sprint 3 — Bundle Code-Splitting & UX Polish:** `React.lazy()` route/modal splitting (`dashboard-web` 892 kB → ~190 kB initial JS, `menu-web` 411 kB → ~240 kB); add-to-cart confirmation toast; shareable `?product=<id>` deep links; MongoDB compound index `{ tenantId: 1, deletedAt: 1, sortOrder: 1 }` & public field projections; PWA manifest.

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

---

## 2. Key File Map

| Area | Key Files |
| --- | --- |
| **API Models, Storage & Pricing** | `api-server/src/models.ts`, `api-server/src/config.ts`, `api-server/src/cloudflare-storage.ts`, `api-server/src/media-cleanup.ts`, `api-server/src/order-pricing.ts`, `api-server/src/offer-pricing.ts`, `api-server/src/audit.ts` |
| **API Routes** | `api-server/src/routes/public.routes.ts`, `public-order.routes.ts`, `public-insights.routes.ts`, `dashboard.routes.ts`, `dashboard-upload.routes.ts`, `dashboard-order.routes.ts`, `dashboard-staff.routes.ts`, `dashboard-audit.routes.ts`, `dashboard-insights.routes.ts`, `dashboard-offer.routes.ts`, `auth.routes.ts` |
| **API Tests** | `api-server/tests/contracts.test.ts`, `ordering-settings.test.ts`, `orders.test.ts`, `staff-and-audit.test.ts`, `insights-and-feedback.test.ts`, `offers.test.ts`, `uploads.test.ts` |
| **Dashboard Pages & Components** | `dashboard-web/src/pages/OrdersPage.tsx`, `OrderingSettingsPage.tsx`, `OffersPage.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `StaffPage.tsx`, `AuditLogsPage.tsx`, `BrandingPage.tsx`, `ChangePasswordPage.tsx`, `AccountPage.tsx`, `components/DashboardLayout.tsx`, `components/CreateResourceModal.tsx`, `components/ImageUploadField.tsx`, `components/ChartHost.tsx`, `components/PageTitle.tsx`, `api/client.ts`, `api/errors.ts`, `resourceFilter.ts`, `auditFormat.ts`, `crud.css`, `identity.css` |
| **Dashboard Tests** | `dashboard-web/src/app.test.ts`, `api/errors.test.ts`, `auditFormat.test.ts`, `resourceFilter.test.ts`, `pages/OrdersPage.test.tsx`, `pages/PhaseA.test.tsx`, `pages/PhaseB.test.tsx`, `pages/PhaseC.test.tsx` |
| **Menu Components & Logic** | `menu-web/src/cart.ts`, `quantity.ts`, `insights.ts`, `productSearch.ts`, `utils.ts`, `components/CartDrawer.tsx`, `ProductModal.tsx`, `OffersBanner.tsx`, `FeedbackSection.tsx`, `Footer.tsx`, `MenuSkeleton.tsx`, `QuantityStepper.tsx`, `styles.css` |
| **Menu Tests** | `menu-web/src/app.test.ts`, `cart.test.ts`, `quantity.test.ts`, `insights.test.ts`, `productSearch.test.ts`, `components/CartDrawer.test.tsx`, `FeedbackSection.test.tsx`, `Footer.test.tsx`, `OffersBanner.test.tsx`, `ProductModal.test.tsx` |

---

## 3. Verified Test & Build Status (as of 2026-12-03)

| App | Tests | Build |
| --- | --- | --- |
| `api-server` | 7 files / 55 tests passed (`npm test --prefix api-server`) | `tsc` passed |
| `dashboard-web` | 8 files / 20 tests passed (`npm test --prefix dashboard-web`) | `tsc -b && vite build` passed |
| `menu-web` | 10 files / 38 tests passed (`npm test --prefix menu-web`) | `tsc -b && vite build` passed |

---

## 4. Constraints & Guidelines for Future Agents

1. **Never run `npm run seed`** against any existing or production database.
2. **Preserve core invariants:**
   - Two-decimal `kg` support (`0.01..1000`, `+/- 0.1 kg`) and whole-number `piece` quantities.
   - Server-side pricing authority in `order-pricing.ts` and `offer-pricing.ts` (never trust client totals).
   - Order checkout retry idempotency via `{ tenantId, attemptId }`.
   - Never label WhatsApp checkout clicks as confirmed sales.
   - Keep `extraGroups` / `variantGroups` index ordering consistent across `ProductModal.tsx`, `CartDrawer.tsx`, `order-pricing.ts`, and `offer-pricing.ts` (`[...variantGroups, ...extraGroups]`).
   - Keep Arabic (RTL) + English (LTR), light + dark themes, and mobile responsiveness working across all screens.
   - Use `react-icons` (`react-icons/lu`, `react-icons/fa6`) for any new icons.
3. **Environment notes (Windows):**
   - PowerShell 5.1 does not support `&&`; chain commands with `; if ($LASTEXITCODE -eq 0) { ... }`.
   - `error-handler.ts` masks 400 error messages in production; catch `OrderValidationError` explicitly in route handlers when returning user-facing 400 validation errors.
