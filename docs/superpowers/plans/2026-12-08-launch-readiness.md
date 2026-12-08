# Cafe Launch Readiness Implementation Plan

**Goal:** Close the four launch gaps identified in the project review: review consent, reliable dashboard sessions, production acceptance, and browser smoke coverage.

**Architecture:** Store explicit review-publication consent separately from follow-up contact data. Serve dashboard API traffic through a same-origin Vercel rewrite. Keep acceptance checks read-only until cafe-approved values and authenticated production access are available. Exercise the main menu and dashboard paths in a real browser against controlled test responses.

**Tech Stack:** Express, MongoDB/Mongoose, React, Vite, Vitest, Playwright, Vercel.

**Basis:** User request on 2026-12-08, `docs/antigravity-final-handoff.md`, and `DEPLOYMENT.md`.

## Task 1: Public review consent

- [x] Add failing API tests for private feedback, explicit consent, blocked approval, and public serialization without contact details.
- [x] Add a failing menu test for clear bilingual opt-in copy and default-off behavior.
- [x] Store `allowPublicReview`; reject approval without consent; filter public reviews by consent; never expose contact name or phone.
- [x] Update dashboard feedback display and menu form, then run targeted API and menu tests.

## Task 2: Dashboard authentication routing

- [x] Add a failing browser or integration test that expects dashboard login to use same-origin `/api` and retain its session.
- [x] Add a Vercel API rewrite before the SPA fallback and use `/api` for production dashboard requests.
- [ ] Document the rollout and verify the rewrite and cookie behavior after deployment. Rollout is documented; live verification awaits deployment.

## Task 3: Cafe acceptance and production checks

- [ ] Check the live health, menu, dashboard, public menu payload, QR target, and public images without changing live data. Public endpoints and five images were checked; the authenticated QR target remains unavailable.
- [ ] Verify R2 upload/delete only if authenticated production access and disposable media are available.
- [ ] Compare menu data with manager-approved prices, WhatsApp number, and hours when provided; record any remaining checks precisely.

## Task 4: Browser smoke tests

- [x] Add Playwright coverage for product to cart to saved order to WhatsApp and dashboard login/session.
- [ ] Run tests on available desktop and mobile browsers, followed by the complete unit suite and production builds. Four browser tests passed; a full unit run passed before one additional demo test was added. TypeScript builds passed; the final menu Vite build is blocked by sandbox `spawn EPERM` and automatic approval review usage limit.

## Review focus

- Legacy feedback approved before consent must disappear from the public menu.
- Public reviews must never include follow-up contact fields.
- Dashboard login must work with first-party cookies after the Vercel rewrite is deployed.
- Smoke tests must not write to the production database or send real WhatsApp messages.
- Unverified cafe values and authenticated R2 operations must be listed as outstanding, not marked passed.
