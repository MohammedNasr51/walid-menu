# Cafe menu ordering: first delivery

## Intent

Let a customer assemble a precise sweets order on the public menu and hand it to the cafe in WhatsApp. The manager wants a dashboard record as soon as the customer presses the order button. Customers provide their name and delivery details in the WhatsApp conversation, not in the menu.

## Goals and scope

- The manager can set a product's sales unit to `piece` or `kg` and its price per unit. A kilogram product accepts positive quantities with up to two decimal places; its buttons move by 0.1 kg and customers can type an amount. Each cart line can carry free-text preparation notes, so a mixed kilo or half kilo can be described exactly. Ordinary products support whole-number quantities.
- A customer can choose existing size options, quantity, and a note, add an available product to the cart, edit or remove lines, and see a calculated total. Unavailable products cannot be added.
- The cart survives refresh and return visits on the same device through local storage. It is reconciled against the latest menu before order submission so removed/unavailable products and changed prices are handled visibly.
- The manager can set a WhatsApp ordering number in the dashboard. Without a valid number the order button is disabled with a clear explanation. No demo phone number is used as a fallback.
- Pressing “Order via WhatsApp” submits a server request containing product IDs, selected options, quantities and notes. The server validates the current tenant's products and recalculates prices. On successful persistence, it returns an order number and a prefilled WhatsApp message. The browser opens the WhatsApp link; the cart stays on the device so the customer can retry or adjust it.
- The dashboard shows orders, newest first, with number, timestamp, item breakdown, notes, and total. Status starts as `WhatsApp opened`; staff can mark it `confirmed` or `cancelled`. The status describes the workflow, not proof that a message was sent.
- Arabic and English menu copy; readable mobile cart and clear loading/error/retry states. Dashboard order management in Arabic, consistent with the existing UI.

## Non-goals and constraints

- No in-site collection of customer name, phone or address. No checkout, payment, automated WhatsApp sending, delivery assignment, or claim that a WhatsApp message was actually delivered.
- No multi-device cart sync. No offers, feedback, usage analytics or multi-user management in this first delivery.
- Existing React/TypeScript apps and Express/MongoDB API remain the implementation base. Every order and dashboard query is scoped by server-resolved tenant ID. A public order endpoint needs input limits, validation and rate limiting.
- Seed data is demo-only and must not be used to reset real orders or configuration. Production WhatsApp number comes from the cafe.

## Approach decision

Chosen: keep the draft cart on the customer's device, then create a server order on the button press before opening WhatsApp. This keeps browsing quick and makes the manager's click-time record possible. Alternative: persist each cart change on the server, which could support cross-device recovery but adds identity/session complexity the cafe has not asked for.

## Data and interaction design

- Product gets an explicit sales unit (`piece` by default, `kg` where configured). Existing prices remain numeric EGP prices per selected unit. Quantity is a positive integer for `piece` and a positive decimal with up to two places for `kg`. The kilo stepper moves by 0.1 kg and also accepts a typed amount. The note applies to an individual cart line, not the entire order; lines with different notes stay separate.
- Local cart stores stable product IDs, choices, quantity and notes. Display names and current price are read from the live menu rather than trusted from storage. Cart line calculations include the selected size price delta; unsupported/stale choices prompt correction.
- The public order endpoint stores a snapshot of product names, unit, selected options, notes, unit price, line total and order total, plus timestamp and status. It generates a tenant-scoped reference. It never trusts prices or names supplied by the browser.
- The WhatsApp text includes the reference, every line's name, unit/quantity, selected size, note, line total, order total, and a short prompt to provide contact and delivery details in chat. If saving fails, WhatsApp does not open and the customer gets a retry action. Repeated clicks should avoid accidental duplicate orders while a request is in progress; network retries need an idempotency key for the same checkout attempt.
- The ordering number belongs to the tenant and is editable by an owner in dashboard settings. The dashboard's orders list allows staff to update status, while order content stays immutable.

## Later deliveries from manager notes

1. Configurable, moving offers banner: dashboard authoring and click-to-add its defined items to cart.
2. Usage and order analytics: visits, product views, cart additions, WhatsApp button clicks, and most requested products. A click-time order is a request attempt; confirmation is a separate staff action.
3. Short digital-versus-paper feedback form with dashboard aggregates.
4. Multiple dashboard users, role permissions, and complete audit log for create/update/delete/status changes.

Each later delivery receives its own focused design and acceptance checks before implementation.

## Acceptance checks

- A half-kilo item with a preparation note appears correctly in cart, server order, dashboard and WhatsApp text.
- A piece item uses integer quantity and selected size price; server rejects forged price, invalid quantity and unavailable/foreign-tenant products.
- Refresh keeps the cart, but menu price or availability changes are reflected before order submission.
- One successful press creates one visible order before WhatsApp opens; failure creates no misleading client-side success. Staff can mark it confirmed or cancelled.
- A missing WhatsApp number prevents checkout without creating an unusable order.
