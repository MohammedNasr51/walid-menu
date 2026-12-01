# Waleed Digital Menu — Final Implementation & Agent Handoff

- **Date:** 2026-12-01
- **Repository:** `https://github.com/MohammedNasr51/waled-menu.git` (`main`)
- **Workspace Scope:** Unified across all three apps (`api-server/`, `dashboard-web/`, `menu-web/`). The earlier parallel Codex/Antigravity ownership split in `docs/antigravity-manager-roadmap.md` is complete; future agents may work across all three apps while preserving the contracts below.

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
  - Rate-limited `POST /api/public/:slug/feedback` (`rating: "better" | "same" | "worse"`, optional `comment` <= 500 chars; rejects unknown/PII keys).
- **Dashboard views (`api-server/src/routes/dashboard-insights.routes.ts`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`):**
  - `GET /api/dashboard/analytics` with date-range presets; derives `mostRequestedProducts` strictly from saved `Order` snapshots and clearly distinguishes WhatsApp checkout clicks from staff-confirmed orders.
  - `GET /api/dashboard/feedback` aggregates totals, percentages, and newest-first anonymous comments.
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
  - Full CRUD, sort ordering, enable/disable toggle, scheduling (`validFrom` / `validTo`), raster image upload (data URL up to 1.5 MB or `/...` or `http(s)://...`), and live customer cart preview.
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

---

## 2. Key File Map

| Area | Key Files |
| --- | --- |
| **API Models & Pricing** | `api-server/src/models.ts`, `api-server/src/order-pricing.ts`, `api-server/src/offer-pricing.ts`, `api-server/src/audit.ts` |
| **API Routes** | `api-server/src/routes/public.routes.ts`, `public-order.routes.ts`, `public-insights.routes.ts`, `dashboard.routes.ts`, `dashboard-order.routes.ts`, `dashboard-staff.routes.ts`, `dashboard-audit.routes.ts`, `dashboard-insights.routes.ts`, `dashboard-offer.routes.ts`, `auth.routes.ts` |
| **API Tests** | `api-server/tests/contracts.test.ts`, `ordering-settings.test.ts`, `orders.test.ts`, `staff-and-audit.test.ts`, `insights-and-feedback.test.ts`, `offers.test.ts` |
| **Dashboard Pages & Components** | `dashboard-web/src/pages/OrdersPage.tsx`, `OrderingSettingsPage.tsx`, `OffersPage.tsx`, `AnalyticsPage.tsx`, `FeedbackPage.tsx`, `StaffPage.tsx`, `AuditLogsPage.tsx`, `ChangePasswordPage.tsx`, `AccountPage.tsx`, `components/CreateResourceModal.tsx`, `components/PageTitle.tsx`, `crud.css` |
| **Dashboard Tests** | `dashboard-web/src/app.test.ts`, `pages/OrdersPage.test.tsx`, `pages/PhaseA.test.tsx`, `pages/PhaseB.test.tsx`, `pages/PhaseC.test.tsx` |
| **Menu Components & Logic** | `menu-web/src/cart.ts`, `quantity.ts`, `insights.ts`, `productSearch.ts`, `utils.ts`, `components/CartDrawer.tsx`, `ProductModal.tsx`, `OffersBanner.tsx`, `FeedbackSection.tsx`, `Footer.tsx`, `MenuSkeleton.tsx`, `QuantityStepper.tsx`, `styles.css` |
| **Menu Tests** | `menu-web/src/app.test.ts`, `cart.test.ts`, `quantity.test.ts`, `insights.test.ts`, `productSearch.test.ts`, `components/CartDrawer.test.tsx`, `FeedbackSection.test.tsx`, `Footer.test.tsx`, `OffersBanner.test.tsx`, `ProductModal.test.tsx` |

---

## 3. Verified Test & Build Status (at `fe9bec0`)

| App | Tests | Build |
| --- | --- | --- |
| `api-server` | 6 files / 46 tests passed (`npm test --prefix api-server`) | `tsc` passed |
| `menu-web` | 10 files / 34 tests passed (`npm test --prefix menu-web`) | `tsc -b && vite build` passed |
| `dashboard-web` | 5 files / 12 tests passed (`npm test --prefix dashboard-web`) | `tsc -b && vite build` passed |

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
