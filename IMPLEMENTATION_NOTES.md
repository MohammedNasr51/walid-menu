# Implementation Notes

## Completed

- Separate public menu, dashboard, and API projects
- Tenant-aware Mongoose models and tenant-scoped REST operations
- Cookie authentication, roles, password hashing, rate limiting, Helmet, CORS, validation, audit logging, and soft deletion
- 6 bilingual categories and 24 bilingual demo products, including variants, extras, discounts, featured and unavailable states
- Two shared-menu locations
- Arabic RTL and English LTR public menu, search, sticky navigation, responsive cards, modal details, EGP prices, share and contact actions
- Dashboard login, overview, branding with preview, category/product/location management, duplication, deletion, publishing, QR download, and account view
- MongoDB Docker Compose, environment examples, seed command, root convenience commands, and project READMEs

## Assumptions

- Both demo locations share one menu, prices, and availability.
- The English translations, prices, products, opening hours, and descriptions are prototype content.
- Images use a replaceable local decorative placeholder until licensed customer photography is supplied.
- One owner-facing dashboard is in scope; super-admin is represented in the role model but has no UI in this prototype.

## Known limitations

- No ordering, checkout, payment, inventory, or visitor analytics by design.
- Image fields accept URLs; managed upload/storage is a future integration.
- Draft/publish is a simple publication marker, not full version history.
- Reordering data is supported through `sortOrder`; drag-and-drop is not included.
- Password change and refresh-token rotation are recommended for the pilot hardening phase.

## Recommended next features

1. Import the verified customer menu and licensed product photography.
2. Add Cloudinary uploads with file type and size validation.
3. Add drag-and-drop category/product ordering and richer variant editing.
4. Add refresh-token rotation, CSRF tokens, password recovery, and owner invitations.
5. Add custom domains, a super-admin console, backups, uptime monitoring, and error tracking.

## Where to change content

- Brand tokens and initial business identity: `api-server/src/seed.ts`
- Public visual styling: `menu-web/src/styles.css`
- Dashboard visual styling: `dashboard-web/src/styles.css`
- Demo menu, prices, locations, translations, and opening hours: `api-server/src/seed.ts`
- Supplied logo assets: `assets/waleed-eltantawy-logo.png`, `menu-web/public/logo.png`, and `dashboard-web/public/logo.png`
