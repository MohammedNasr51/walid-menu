# Cafe Ordering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers configure piece or weight-based products, keep a local cart, and create a dashboard-visible order before opening a prefilled WhatsApp conversation.

**Architecture:** The React menu owns a browser-local draft cart. The Express API validates current product data, persists an immutable order snapshot keyed by a checkout attempt ID, and returns a WhatsApp URL. The React dashboard configures the WhatsApp number and displays/staff-updates orders.

**Tech Stack:** React 19, TypeScript, Vite, Express 5, Mongoose 8, MongoDB, Zod, Vitest/Supertest.

**Spec:** `docs/superpowers/specs/2026-11-28-cafe-ordering-design.md` (read it first; kilo quantities now allow positive decimals with up to two places).

## Global Constraints

- Do not collect name, phone or address on the site; the customer supplies them in WhatsApp.
- Persist the order on button press before opening WhatsApp; `whatsapp_opened` means a handoff attempt, not a confirmed sent message.
- All dashboard and public order data is scoped by the server-resolved tenant ID. Never trust client prices, names or tenant IDs.
- No demo WhatsApp number fallback. Keep the existing project structure and Arabic/English public menu.
- Do not run the destructive `npm run seed` against any shared or production database.
- Existing files under this project are currently untracked in a larger `E:/work_project` repository; do not stage or commit unrelated sibling projects.

## Review Focus

- Retry after an ambiguous network response returns the same order for the same checkout attempt ID; no duplicate record.
- A forged price or product ID from another tenant cannot affect the stored total or expose another tenant's product.
- A stale cart (deleted/unavailable product or removed option) surfaces a correction before checkout.
- Quantity `0`, negative, fractional pieces, and invalid kilogram fractions are rejected by the API.
- Invalid or missing WhatsApp number cannot create a successful checkout.

## File map and contract

API files: `api-server/src/models.ts` defines product unit, tenant ordering number and order snapshot; `api-server/src/routes/public.routes.ts` serves menu configuration; `api-server/src/routes/public-order.routes.ts` owns public checkout; `api-server/src/routes/dashboard-order.routes.ts` owns order list/status and WhatsApp setting; `api-server/src/app.ts` mounts routes; focused tests go in `api-server/tests/`.

Menu files: `menu-web/src/types.ts` owns API-facing types; `menu-web/src/cart.ts` owns local storage, reconciliation and totals; `menu-web/src/components/CartDrawer.tsx` owns cart editing/checkout; `menu-web/src/components/ProductModal.tsx` owns add-to-cart choices/quantity/note; `menu-web/src/App.tsx` connects them; public copy/styles are updated in existing files.

Dashboard files: `dashboard-web/src/types.ts`, `dashboard-web/src/components/CreateResourceModal.tsx` edit unit; `dashboard-web/src/pages/OrdersPage.tsx` shows orders; `dashboard-web/src/pages/OrderingSettingsPage.tsx` edits number; `dashboard-web/src/App.tsx` and `components/DashboardLayout.tsx` add navigation.

Contract to freeze before parallel work:

- `Product.salesUnit: "piece" | "kg"`, default `"piece"`; `basePrice` is EGP per unit. `kg` accepts positive quantities with up to two decimal places, including 0.3 and 1.1; piece accepts positive integers. A size option's `priceDelta` applies per unit.
- Public menu response includes `tenant.orderingWhatsapp` (digits, international format) and `products[].salesUnit`.
- `POST /api/public/:slug/orders` body: `{ attemptId: string, locale: "ar"|"en", items: [{ productId: string, quantity: number, choices: [{ groupIndex: number, choiceIndexes: number[] }], note: string }] }`.
- Successful response: `{ orderId: string, reference: string, total: number, whatsappUrl: string }`. Same tenant+attemptId returns the stored order and same response. Validation failures use 4xx with a clear `message`.
- `GET /api/dashboard/orders` returns `{ _id, reference, createdAt, status, total, items }[]`; `PATCH /api/dashboard/orders/:id/status` takes `{ status: "confirmed"|"cancelled" }`. Initial status `whatsapp_opened`.
- `GET /api/dashboard/ordering-settings` returns `{ orderingWhatsapp: string }`; `PATCH` accepts the same shape and is owner-only.

---

### Task 1: Product unit and WhatsApp configuration in API

**Files:** Modify `api-server/src/models.ts`, `api-server/src/routes/public.routes.ts`; create `api-server/src/routes/dashboard-order.routes.ts`, `api-server/tests/ordering-settings.test.ts`; modify `api-server/src/app.ts`.

**Interfaces:** Produces `Product.salesUnit`, `Tenant.orderingWhatsapp`, `GET/PATCH /dashboard/ordering-settings` and public menu fields from the contract above. Owner-only setting update; validate `^[1-9][0-9]{7,14}$` after stripping optional `+` and spacing before storage. Do not accept arbitrary tenant fields.

- [ ] Step 1: Write failing tests for existing product defaulting to `piece`, menu exposing unit/number, valid number update by owner, and 403 for editor or invalid number.
- [ ] Step 2: Run `npm test --prefix api-server -- ordering-settings.test.ts`; expect these new cases to fail.
- [ ] Step 3: Add schema defaults, restricted setting route and public response fields. Mount the route.
- [ ] Step 4: Run the focused test; expect PASS, then `npm run build --prefix api-server`; expect exit 0.
- [ ] Step 5: Review only touched files; commit only if this project has been intentionally added to a scoped branch, otherwise record the changed-file list for handoff.

### Task 2: Checkout persistence and order administration in API

**Files:** Modify `api-server/src/models.ts`, `api-server/src/app.ts`, `api-server/src/routes/dashboard-order.routes.ts`; create `api-server/src/routes/public-order.routes.ts`, `api-server/src/order-pricing.ts`, `api-server/tests/orders.test.ts`.

**Interfaces:** Consumes Task 1 product unit/number. Produces exact POST/GET/PATCH contract above. Unique index `{tenantId:1, attemptId:1}`; snapshot names/choices/unit/note/price/totals. `priceDelta` and `basePrice` are multiplied by quantity, rounded once to 2 decimals per line. `reference` is unique per tenant and included in WhatsApp text. Server constructs `https://wa.me/<digits>?text=<encoded message>`.

- [ ] Step 1: Write failing tests for a half-kilo mixed order, quarter-kilo quantity, piece size option, idempotent replay, forged price ignored, foreign-tenant/unavailable product rejected, invalid quantities, missing WhatsApp number, and tenant-scoped list/status.
- [ ] Step 2: Run `npm test --prefix api-server -- orders.test.ts`; expect the new tests to fail.
- [ ] Step 3: Implement Zod body limits (1–30 lines; note at most 500 chars), rate limit, current-product pricing, immutable order snapshot and idempotent create. Only return a link after successful save. Validate choice indexes and group rules; deny duplicate selection in one group.
- [ ] Step 4: Implement dashboard list and status update; write audit entry with actor, order and status transition. Do not permit content edits from dashboard.
- [ ] Step 5: Run focused and full API tests plus API build; expect PASS/exit 0.
- [ ] Step 6: Review touched files and stage only scoped paths if committing.

### Task 3: Dashboard product editing and ordering screens

**Files:** Modify `dashboard-web/src/types.ts`, `dashboard-web/src/components/CreateResourceModal.tsx`, `dashboard-web/src/App.tsx`, `dashboard-web/src/components/DashboardLayout.tsx`, relevant CSS; create `dashboard-web/src/pages/OrdersPage.tsx`, `dashboard-web/src/pages/OrderingSettingsPage.tsx`, focused tests.

**Interfaces:** Consumes Tasks 1–2 endpoints. Product form sends `salesUnit`. Orders page renders snapshot and transitions from `whatsapp_opened` to `confirmed` or `cancelled`. Ordering settings allow owner to edit number; editors see read-only state.

- [ ] Step 1: Write failing UI tests for piece/kg product payload, order snapshot and note display, status update, and owner-only number editor.
- [ ] Step 2: Run focused dashboard tests; expect FAIL.
- [ ] Step 3: Implement screens and navigation with clear empty/loading/error states; show stored timestamps in `ar-EG`.
- [ ] Step 4: Run focused/full dashboard tests and dashboard build; expect PASS/exit 0.
- [ ] Step 5: Review changes and stage only dashboard paths if committing.

### Task 4: Local cart and public menu checkout

**Files:** Modify `menu-web/src/types.ts`, `menu-web/src/App.tsx`, `menu-web/src/components/ProductModal.tsx`, `menu-web/src/copy.ts`, `menu-web/src/styles.css`; create `menu-web/src/cart.ts`, `menu-web/src/components/CartDrawer.tsx`, `menu-web/src/cart.test.ts`, focused component tests.

**Interfaces:** Consumes the contract, especially `salesUnit`, number and POST body. `cart.ts` exports `CartLine`, `readCart(): CartLine[]`, `writeCart(lines: CartLine[]): void`, `reconcileCart(lines: CartLine[], products: Product[]): { lines: CartLine[]; issues: string[] }`, and `cartTotal(lines: CartLine[], products: Product[]): number`. Storage key `waleed-menu-cart-v1`.

- [ ] Step 1: Write failing tests for refresh persistence, malformed storage recovery, 0.25/0.5 kg and piece quantities, distinct notes as separate lines, stale product/choice handling, and current-price totals.
- [ ] Step 2: Run focused menu tests; expect FAIL.
- [ ] Step 3: Implement `cart.ts`; keep identifiers/choices/notes in storage and derive names/prices from live menu.
- [ ] Step 4: Extend product modal for quantity, size and note; add cart drawer and bilingual copy. Disable unavailable item add and checkout when configuration is missing.
- [ ] Step 5: On button press, create one UUID `attemptId` for this checkout attempt; POST the server request, then navigate to returned WhatsApp URL. Keep the cart and attempt ID after ambiguous errors for safe retry. Generate a new attempt ID after any cart edit.
- [ ] Step 6: Run focused/full menu tests and menu build; expect PASS/exit 0.
- [ ] Step 7: Review changes and stage only menu paths if committing.

### Task 5: Cross-app acceptance and release notes

**Files:** Modify `README.md`, `DEPLOYMENT.md`; add a focused integration test or documented manual acceptance checklist only for behavior that cannot be covered in unit tests.

**Interfaces:** Consumes all prior tasks; produces deploy instructions and a verified handoff.

- [ ] Step 1: Run `npm test` and `npm run build` from the project directory; expect all three packages PASS/build.
- [ ] Step 2: With a disposable local database, verify quarter/half-kilo note from menu to dashboard/WhatsApp text, price/availability change, idempotent retry, and staff status update. Never seed a live database.
- [ ] Step 3: Test on mobile width and both languages; verify WhatsApp handoff works without losing the saved cart. Document any browser limitation around new-tab blocking.
- [ ] Step 4: Update README/deployment steps, including how owner sets the real WhatsApp number and that click-time order status is not proof of message delivery.
- [ ] Step 5: Record commands, results, outstanding limitations and changed files for reviewer handoff.

## Parallel handoff

Antigravity owns Tasks 1–2 and only `api-server/**`. Codex can own Tasks 3–4 and only `dashboard-web/**` and `menu-web/**`, using the frozen API contract above. Do not let both agents edit root docs, package locks or shared repository config at once. Task 5 starts only after both sides finish. If separate branches/worktrees are used, first commit/import this untracked project into a scoped repository or branch intentionally; otherwise work in the same folder with strict path ownership and inspect diffs before integration.
