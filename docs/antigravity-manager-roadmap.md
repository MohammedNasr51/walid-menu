# Manager requirements: parallel handoff

## Ownership while both agents work

- **Codex:** `menu-web/**` only: global search, product presentation, floating controls, and future public-facing feedback, analytics event calls, and offers banner.
- **Antigravity:** `api-server/**` and `dashboard-web/**` only: data models, secure endpoints, roles, audit records, and manager screens for the remaining requirements.
- Both may read the other areas. Neither edits the other's area without first coordinating a contract. Root documents are coordination artifacts; do not rewrite this file concurrently. Do not run `npm run seed` on real data. Before commits, review `git status` and stage only owned paths.

## Send this first to Antigravity

> Read `notes.txt`, `docs/superpowers/specs/2026-11-28-cafe-ordering-design.md`, and this handoff. The ordering API is already implemented. Own only `api-server/**` and `dashboard-web/**`. Start with Phase A below. Write focused tests for authorization and audit behavior, run tests/build, and report exact API contracts so Codex can integrate the public menu. Do not edit `menu-web/**`. Do not seed or reset a non-disposable database. Do not commit other agents' files.

## Phase A: dashboard users and complete audit log

Create owner-managed staff accounts with `owner` and `editor` roles. Existing seeded owner remains usable. Owner may create, list and disable editors and reset an editor password; editor cannot manage users or change the WhatsApp ordering number. Each staff member uses a separate login. Disabled users are rejected by login and existing sessions cease to authorize requests. Avoid showing or storing plaintext passwords after creation; if there is no email infrastructure, show a generated initial password only once to the owner and require change on first login (or present a safe password-setting flow).

Add tenant-scoped audit records for create, update, delete/restore and status changes across branding, categories, products, locations, orders, ordering settings and staff accounts. Show actor, timestamp, action, entity and concise before/after summary in an owner-only dashboard screen. Do not log password values, tokens or full sensitive payloads. Test cross-tenant isolation, role enforcement, disabled sessions and every mutation family. Existing `AuditLog` records need not be migrated destructively; render them with an appropriate legacy label.

## Phase B: analytics and feedback APIs/dashboard

After Phase A, agree on a public event contract with Codex before implementation. Initial events: menu view, product detail view, add-to-cart and checkout button press. Store anonymous event counts by tenant, time bucket and product where relevant; do not claim checkout clicks are confirmed sales. Dashboard should show a date range, views, product interest, cart additions, order starts and staff-confirmed orders. Derive most-requested products from stored order snapshots, not clicks alone; label each metric precisely. Limit public event volume, validate tenant/product IDs, and prevent raw analytics endpoints from exposing other tenants' data.

Feedback contract proposal: `POST /api/public/:slug/feedback` with `{ rating: "better"|"same"|"worse", comment?: string }`, comment <= 500 chars; response 201. Dashboard aggregates count and percentages, with optional comments, newest first. No customer identity is collected. Add rate limiting and reasonable abuse protection; do not promise one-person-one-vote without an identity mechanism. Codex will implement the public form after the endpoint is agreed.

## Phase C: offers API/dashboard

After Phase B, agree on an offer response shape with Codex. Owner/editor can create, edit, order, schedule and disable offers. Each offer has Arabic/English title and short description, optional image URL, valid-from/to dates, and a list of product IDs with quantity and optional preselected choices. Ensure product IDs belong to the same tenant. Define how any discount affects per-line prices on the server before Codex builds click-to-cart. Public menu returns only active offers. Dashboard preview should make it clear what a customer will add to their cart. Avoid direct writes to `menu-web/**`; Codex owns the moving banner and add-to-cart behavior.

## Integration gate after each phase

Run the API and dashboard tests/builds, publish the exact request/response examples to Codex, and leave deployment and production data unchanged. Codex then integrates the public menu, checks mobile/Arabic/English behavior, and runs the full suite.
