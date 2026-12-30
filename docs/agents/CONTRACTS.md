# Contracts — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · GET /api/health — liveness and database check · provided
- C-002 · Auth API — session login and sign-up for the SPA · provided
- C-003 · Catalog API — the products on sale and the estimate of one item · provided
- C-004 · Menu API — the owner's products, prices and photos · provided
- C-005 · Address API — is an address in a delivery zone · provided
- C-007 · Orders API — the preview, placing an order, a customer's own orders, changing and cancelling one, accepting a proposed day · provided
- C-008 · Production API — the board and the day's pickups · provided
- C-009 · Courier API — today's route, starting it, delivered with a photo, a problem · provided
- C-010 · Calendar API — the owner's month, what a change does to the orders, and one save for both · provided
- C-011 · Reports API — the owner's three reports for a month · provided
- C-006 · Nominatim — OpenStreetMap's address search · external

---

## Provided
<!-- The app's HTTP API: one C- entry per area, with a link to its docs (OpenAPI or API.md) once they exist. -->

### C-001 · GET /api/health — liveness and database check
- **Status:** approved
- **Interface:** HTTP `GET /api/health`, no auth
- **Consumers:** `scripts/smoke.sh` (plan 5), uptime checks
- **Shape:** 200 `{"status":"ok","db":"ok"}` when the database answers a query; 503 `{"status":"error","db":"down"}` when it does not. No other fields.
- **Rules:** never requires auth; never returns error details (they go to the log).
- **Evidence:** backend/app/Http/Controllers/HealthController.php:18, backend/routes/api.php:7, backend/tests/Feature/HealthTest.php
- **Source:** user (plan 1 approved 2026-12-05) · confidence high
- **Confirmed:** 2026-12-05

### C-002 · Auth API — session login and sign-up for the SPA
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004): `GET /sanctum/csrf-cookie`, `POST /api/register`, `POST /api/login`, `GET /api/me`, `POST /api/logout`
- **Consumers:** the React SPA (`frontend/src/api.ts`), `scripts/smoke.sh` (plan 5)
- **Shape:**
  - `GET /sanctum/csrf-cookie` → 204, sets the `XSRF-TOKEN` cookie. Send it back as the `X-XSRF-TOKEN` header on every POST.
  - `POST /api/register` `{name, email, password, age_confirmed}` → 201 `{id, name, email, role: "customer", email_verified: false}`, logged in at once with a new session id; a confirmation email is queued (D-021) unless the shop's 100 of the day are used up; an address held by an account never confirmed for 24 hours is free again | 422 `{message, errors: {field: [code]}}` with codes, never sentences (D-005): `required`, `email`, `max`, `taken` (email), `accepted` (age_confirmed, D-021), and for the password `min`, `mixed`, `numbers`, `symbols` (D-036) | 429 (more than 5 sign-ups per minute per IP) | 403 (not from the SPA's origin) | 419 (CSRF token missing or wrong). The role is always `customer`; a `role` in the input is ignored.
  - `POST /api/login` `{email, password}` → 200 `{id, name, email, role, email_verified}` | 422 `{message, errors}` (same message for an unknown email and a wrong password) | 429 (more than 5 attempts per minute per email and IP) | 403 (not from the SPA's origin) | 419 (CSRF token missing or wrong).
  - `GET /api/me` → 200 `{id, name, email, role, email_verified}` | 401. `email_verified` is always true for staff.
  - `POST /api/email/verify/{id}/{hash}?expires=…&signature=…` (the email's link, opened by the SPA at `/confirmare-email`; no login needed) → 204, the address is confirmed (again: 204) | 403 `{message: "invalid_link"}` (expired, altered, or not this account's address) | 429 (more than 10 a minute per IP).
  - `POST /api/email/resend` (a logged-in customer) → 204, a new link is queued; nothing is sent when the address is already confirmed | 429 (more than 1 a minute or 5 a day per customer, or the shop's 100 links of the day are used up; Retry-After says how long).
  - `POST /api/logout` → 204 | 401.
  - `role` is one of `customer`, `confectioner`, `courier`, `owner`.
  - The email is trimmed and lowercased at sign-up and at login.
- **Rules:** requests must come from an origin in SANCTUM_STATEFUL_DOMAINS and send cookies (`credentials: include`). Routes for one role use the `role:<roles>` middleware and return 403 to others.
- **Evidence:** backend/routes/api.php:9, backend/app/Http/Controllers/AuthController.php, backend/tests/Feature/AuthTest.php
- **Source:** user (plan 3 approved 2026-12-05; sign-up with plan 5, 2026-12-14) · confidence high
- **Confirmed:** 2026-12-22

### C-003 · Catalog API — the products on sale and the estimate of one item
- **Status:** approved
- **Interface:** HTTP, public (guests included, no session needed): `GET /api/catalog`, `GET /api/catalog/{id}/estimate`
- **Consumers:** the React SPA (`frontend/src/api.ts`)
- **Shape:**
  - `GET /api/catalog` → 200 `{notice_days, busy_notice_days, products: [{id, category, unit, name, description, price_per_100g, price_per_piece, box_weight_g, photo_url}]}`. `category` is `cake`, `prajituri`, `tarte`, `eclere`, `saratele` or `bucata`; `unit` is `cake`, `box` or `piece`; money is lei as a string with 2 decimals (`"12.50"`); a product has exactly one of `price_per_100g` and `price_per_piece` (a `piece`), the other is null; `description`, `box_weight_g` and `photo_url` may be null. Only active products; a box product without a weight is left out (D-032). Sorted by category position, then product position. Names and descriptions are Romanian only (D-030).
  - `GET /api/catalog/{id}/estimate?weight_g=2000&figurines=1` (a cake), `?boxes=2` (a box) or `?pieces=6` (a piece) → 200 `{price_per_100g, price_per_piece, extras, estimate}` in lei | 422 `{message, errors: {field: [code]}}` with the codes `cake_weight`, `box_count`, `box_options`, `piece_count` (not 1 to 300), `piece_options` | 404 (unknown, inactive or not orderable) | 429 (more than 60 a minute per IP).
- **Rules:** the estimate is computed on the server by the same code that prices an order (`OrderPricing`, D-012, D-032, D-034); the client never sends a price. Read-only: nothing is stored.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/CatalogController.php:22, backend/tests/Feature/CatalogTest.php, frontend/src/api.ts
- **Source:** user (plan 6 approved 2026-12-14) · confidence high
- **Confirmed:** 2026-12-21

### C-004 · Menu API — the owner's products, prices and photos
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), owner only: `GET /api/menu`, `POST /api/menu`, `PUT /api/menu/{id}`, `POST /api/menu/{id}/photo`
- **Consumers:** the React SPA (`frontend/src/api.ts`)
- **Shape:** a *product* is the C-003 product plus `active` (boolean). Errors are 422 `{message, errors: {field: [code]}}` with codes, never sentences, as in C-002.
  - `GET /api/menu` → 200 `{products: [product]}`: every product, hidden ones and boxes without a weight included, in catalog order.
  - `POST /api/menu` with `{category, name, description, price_per_100g, box_weight_g, active}`, or `price_per_piece` instead of `price_per_100g` for the `bucata` category → 201 product, last in its category.
  - `PUT /api/menu/{id}` with the same fields but `category` → 200 product. `description` may be null or left out (both empty it); `box_weight_g` is null or left out for a cake and a piece. 404 for an unknown product.
  - `POST /api/menu/{id}/photo`, multipart, field `photo` → 200 product with its new `photo_url`.
  - Money is a string in lei with a point and at most 2 decimals (`"12.5"`), sent back with 2. Codes: `category`: `required`, `category`, `fixed` (sent in a `PUT`); `name`: `required`, `max`; `description`: `max`; `price_per_100g` and `price_per_piece`: `required`, `price` (also the other kind of price sent); `box_weight_g`: `required`, `box_weight` (not a whole number from 1 to 100000, or sent for a cake or a piece); `active`: `required`; `photo`: `required`, `photo_type`, `photo_size`.
- **Rules:** 401 for a guest, 403 for any role but the owner. The category cannot be changed by `PUT` (D-038). Photos follow D-039. C-003 does not change.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/MenuController.php, backend/tests/Feature/MenuTest.php, backend/tests/Feature/PiecesTest.php, frontend/src/api.ts
- **Source:** user (plan 7 approved 2026-12-16; single pieces with plan 20b, 2026-12-21) · confidence high
- **Confirmed:** 2026-12-21

### C-005 · Address API — is an address in a delivery zone
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), customer only: `POST /api/address-check` `{address}`
- **Consumers:** `PlaceOrder` uses the same lookup when an order is placed (C-007); the React SPA's checkout (`frontend/src/pages/Checkout.tsx`)
- **Shape:** 200 `{in_zone, zone, matched}`: `zone` is `Sibiu`, `Șelimbăr`, `Cisnădie` or null; `matched` is the street and town found (`"Strada Cetății, Cisnădie"`), never a house number. Outside the zones is a 200 with `in_zone: false` | 422 `{message, errors: {address: [code]}}` with `required`, `max` (255 characters) or `not_found` (no such street, or no street typed) | 503 `{message: "unavailable"}` (the lookup service does not answer; or a new street while two others are being looked up, or while this customer's previous one is; or about 5 seconds without a turn): try again in a few seconds. A street already looked up is always answered | 401 | 403 (any role but the customer) | 429 (more than 10 a minute per customer).
- **Rules:** POST, so that addresses stay out of URLs and access logs. An answer can take up to about 10 seconds. Never called while the customer types (C-006). A screen that shows `matched` also shows the OpenStreetMap credit (C-006). The house number is not checked.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/AddressController.php, backend/app/Services/AddressLookup.php, backend/tests/Feature/AddressCheckTest.php
- **Source:** user (plan 8 approved 2026-12-16) · confidence high
- **Confirmed:** 2026-12-21

### C-007 · Orders API — the preview, placing an order, a customer's own orders, changing and cancelling one, accepting a proposed day
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), customer only: `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}`, `POST /api/orders/{id}/cancel`, `POST /api/orders/{id}/accept`
- **Consumers:** the React SPA's checkout (`frontend/src/pages/Checkout.tsx`) and "Comenzile mele" (`frontend/src/pages/MyOrders.tsx`), `scripts/test-photo-storage.sh`
- **Shape:** an *item* is `{product_id, weight_g, figurines, message, notes}` (a cake), `{product_id, boxes, notes}` (a box) or `{product_id, pieces, notes}` (a piece); numbers are JSON numbers. Errors are 422 `{message, errors: {field: [code]}}` with codes, as in C-002; an item's field is `items.<position>.<field>`.
  - `POST /api/orders/preview`, JSON `{fulfilment, items}` → 200 `{items: [{price_per_100g, price_per_piece, extras, estimate}], estimate, days: [{date, reason, from, to}]}`. `fulfilment` is `delivery` or `pickup`; money is lei as in C-003; `days` are today and the next 60 days, each with the window or pickup hours (`"12:00"`, null on a Monday). `reason` is null when the order can be made for that day, else `too_soon`, `too_far`, `monday`, `closed`, `no_delivery`, `window_full` or `full`. Nothing is stored.
  - `POST /api/orders`, multipart: `order` is the JSON `{request_id, fulfilment, fulfilment_date, address, phone, recipient_name, items}`; `photos[<position>]` is the reference photo of the cake at that position in `items` → 201 `{id, status, fulfilment, fulfilment_date, from, to, address, estimate}`. The same `request_id` from the same customer → 200 with the order already placed, whatever the rest says, as long as its fields are valid: a changed order needs a new `request_id`. Cancelling an order frees its `request_id`, so the same request sent after that places a new order.
  - `GET /api/orders` → 200 `{orders: [order]}`, the customer's own only: those to come, the nearest first, then the finished ones, the newest first. An *order* is `{id, status, fulfilment, fulfilment_date, from, to, pickup_until, address, phone, recipient_name, estimate, finished, can_change, change_until, collect?, proposal?, unanswered?, pickup_instead?, items: [{name, weight_g, boxes, pieces, message, figurines, notes, photo, estimate}]}`: `status` as in D-020; `finished` is delivered, picked up, cancelled or its day has passed (D-017), and for a pickup nobody came for the next open day too (D-020): finished and still `ready_for_pickup`, or `confirmed` or `in_production` when the clock was off all its day, it was never collected; `collect` is there only while an order not collected on its day still can be: `{date, until, today}`, the last day, its closing hour and whether it is today; `can_change` is confirmed or waiting for the customer, and today is not after `change_until`, the day before the production day (D-008); `proposal` is there only while the order waits for the customer (D-024): `{date, from, to, reason}`, the day it was for with its hours, and `closed`, `no_delivery` or `capacity`, while `fulfilment_date`, `from` and `to` are the proposed day and `change_until` the last day to answer; `unanswered: true` is a cancelled order whose proposal got no answer (D-020); `pickup_instead: true` was to be delivered, but nobody could and it was already being made (Q-023); `photo` only says there is one.
  - `GET /api/orders/{id}` → 200 with the *order*, to be changed: each of its items also has its `id` and `product_id`.
  - `POST /api/orders/{id}` changes an order, multipart as for placing one, without `request_id`: `order` is the whole order as it should be. An item that is already in it has its `id`, and `photo`: `keep` (the photo on the server stays), `new` (it is in `photos[<position>]`) or null (none, or taken off); items left out are removed. → 200 `{id, status, fulfilment, fulfilment_date, from, to, address, estimate}`. An item left as it was keeps its price, even off sale, and its ticks unless the order moves to another day; a changed or new one gets today's price and no ticks (D-018). The date is checked again only when the items, the date or `fulfilment` change, the address only when it is another one (D-008); the order's own units and delivery count as free. Sent again, it gives the same order. 409 `{message: "too_late"}` as for cancelling; 404 likewise; `items.N.id: item_id` when the line is not, or no longer, in this order, or is there twice.
  - The preview of a change also takes `order_id`, and the items' `id` and `photo`; it answers for the order as it would be saved, and 409 `too_late` or 404 as above.
  - `POST /api/orders/{id}/cancel`, no body → 200 with the *order*, now `cancelled`; one already cancelled → 200, nothing changes. 409 `{message: "too_late"}` when `can_change` is false; 404 for an order that does not exist or is someone else's. All answers with an *order* are `Cache-Control: private, no-store`.
  - `POST /api/orders/{id}/accept` `{date}`, the proposed day the customer saw → 200 with the *order*, now `confirmed`; accepted before → 200, nothing changes and no second email. 409 `{message: "changed"}`: another day is proposed by now; 409 `{message: "too_late"}`: nothing to accept any more; 422 `errors.date`; 404 as for cancelling. Changing a waiting order (another day, or the proposed one kept) confirms it; cancelling it answers the proposal too.
  - Field codes: `required`, `invalid`, `max`, `phone` (not 10 to 15 digits, with spaces and a leading `+`), `not_found` and `outside_zone` (`address`), `unavailable` (`items.N.product_id`: not on sale), `cake_weight`, `box_count`, `box_options`, `piece_count` (not 1 to 300 pieces), `piece_options`, `photo_type`, `photo_size`, `photo_item` (`photos.N`: not a cake of this order).
  - A date that is not possible: 422 `{message: "not_feasible", errors: {fulfilment_date: [reason]}, categories, alternatives}`; for `full` and `window_full`, `alternatives` are the later possible dates and `categories` the full ones.
  - 503 `{message: "unavailable"}`: the address could not be checked (C-005); nothing is saved, send it again later. 413: the photos together are over PHP's 8 MB. 401 | 403 | 403 `{message: "unverified"}` on placing, changing and cancelling, for a customer whose email is not confirmed (D-021, plan 10b; the preview stays open, the user 2026-12-22) | 429 (60 previews, 5 orders placed or changed, 60 lists or single orders and 60 cancellations or acceptances a minute per customer).
- **Rules:** price, units, status, production day and owner are set by the server; the same fields in the input are ignored. The address is ignored for a pickup. Limits (technical, not the shop's): 20 items, 1000 boxes an item, 300 pieces an item (the day's limit for all pieces, D-009: 301 to 1000 get `piece_count`, more than 1000 `max`), message 100 characters (Q-027), notes 1000, address 255, recipient 120, a photo JPEG, PNG or WebP of 2 MB. Photos follow D-037: private, opened only by the staff through C-008.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/OrderController.php, backend/app/Http/Controllers/MyOrdersController.php, backend/app/Services/PlaceOrder.php, backend/app/Services/ChangeOrder.php, backend/app/Services/CancelOrder.php, backend/app/Services/AcceptProposal.php, backend/tests/Feature/AnswerProposalTest.php, backend/tests/Feature/OrdersApiTest.php, backend/tests/Feature/MyOrdersApiTest.php, backend/tests/Feature/ChangeOrderApiTest.php, backend/tests/Feature/PiecesTest.php, backend/tests/Feature/ScheduledStatusesTest.php
- **Source:** user (plan 9 approved 2026-12-16; who opens the photos with plan 13, the list, changing and cancelling with plan 11, single pieces with plan 20b, 2026-12-21; the proposals with plan 17, 2026-12-27) · confidence high
- **Confirmed:** 2026-12-28

### C-008 · Production API — the board and the day's pickups
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004). Confectioner and owner: `GET /api/production`, `PUT /api/production/items/{id}`, `GET /api/production/items/{id}/photo`. Owner only: `GET /api/pickups`, `PUT /api/pickups/{id}`
- **Consumers:** the React SPA's production board (`frontend/src/pages/Production.tsx`)
- **Shape:**
  - `GET /api/production` → 200 `{days: [{date, fulfilment_date, capacity: [{category, used, capacity}], orders: [{id, fulfilment, from, to, zone, items}]}]}`: the production days today and tomorrow. Orders by hour, then number; cancelled ones left out. `capacity` has one row for each daily limit, named by the category that holds it: `cake`, `prajituri` (the boxes of prăjituri, tarte and eclere together), `saratele` and `bucata` (all single pieces) (D-009). An item is `{id, category, name, weight_g, boxes, pieces, message, figurines, notes, photo_url, version, done: {product, message, figurines}}`; `version` is another one once the customer changes the product, not when it is ticked; two of `weight_g`, `boxes` and `pieces` are null, `zone`, `message`, `notes` and `photo_url` may be null, and a part the product does not have is always false in `done`.
  - `PUT /api/production/items/{id}` `{part, done, version}`: `version` as the board showed it (optional), `part` is `product`, `message` or `figurines` → 200 `{id, done}`. The same tick again changes nothing. 409 `{message: "changed"}`: the product is no longer that version, nothing is ticked. 404: not on the board (another day, or cancelled).
  - `GET /api/production/items/{id}/photo` → 200, the image, `Cache-Control: no-store` | 404.
  - `GET /api/pickups` → 200 `{date, from, to, orders: [{id, failed_delivery, since?, picked_up_at, customer, recipient, email, phone, items: [{name, weight_g, boxes, pieces}]}]}`: today's pickups and today's unfulfilled deliveries (`failed_delivery`), picked-up ones included, after the pickups since the last open day not collected (also when the clock never made them ready), whose own day is in `since` (not there for the others; D-020). `picked_up_at` is `"10:20"` or null; `from` and `to` are null on a day without pickups.
  - `PUT /api/pickups/{id}` `{picked_up}` → 200, the order as above; `false` puts it back as it was. The same request again changes nothing. 404: not in today's list, so nothing can be put back the next day.
  - 422 `{message, errors: {field: [code]}}` with `required` or `invalid` | 401 | 403.
- **Rules:** the board never carries a name, email, phone or address; only the pickups do, for the owner (D-025), with `Cache-Control: no-store`. Capacity is counted as at checkout (D-009, D-034). A pickup can be marked before it is "ready for pickup" (10:00, D-020). An order waiting for the customer stays on the board, not in the pickups; plan 17 decides its place.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/ProductionController.php, backend/app/Http/Controllers/PickupController.php, backend/tests/Feature/ProductionApiTest.php, backend/tests/Feature/PiecesTest.php, backend/tests/Feature/ScheduledStatusesTest.php
- **Source:** user (plan 13 approved 2026-12-21; `version` and one row for each limit 2026-12-21; single pieces with plan 20b, 2026-12-21) · confidence high
- **Confirmed:** 2026-12-27

### C-009 · Courier API — today's route, starting it, delivered with a photo, a problem
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), courier only: `GET /api/route`, `POST /api/route/start`, `POST /api/route/orders/{id}/delivered`, `POST /api/route/orders/{id}/problem`, `GET /api/route/orders/{id}/photo`
- **Consumers:** the React SPA's courier screen at `/traseu` (`frontend/src/pages/Courier.tsx`)
- **Shape:**
  - `GET /api/route` → 200 `{date, from, to, started_at, departure, last_eta, stops: [{order_id, position, address, zone, lat, lng, recipient, phone, items: [{name, weight_g, boxes, pieces}], eta, state, at, problem, photo_url}]}`: today's deliveries (D-019). Before the start they are the confirmed and in-production deliveries in plan 15's order (D-007, D-026), and `departure` is the recommended time: the first stop reached as the window opens. Once started, the stops are the ones saved then, and `departure` is `started_at`. Times are `"12:50"` in Romanian time (D-029); `eta` is null for a stop whose street has no point, put last. `state` is `next`, `delivered` or `problem`; `at` is when it was marked; `recipient` is the order's recipient, or the customer's name. `from`, `to`, `departure` and `last_eta` are null on a day without deliveries; `lat`, `lng`, `problem` and `photo_url` may be null.
  - `POST /api/route/start` → 200, the route as above. It saves the route and its stops with the estimated times from now, each order becomes "on the way" (D-020) and each customer is emailed a 30-minute window around the estimate, rounded to 5 minutes (D-013, the user 2026-12-22) and never starting before the delivery hours; a stop without an estimate gets the delivery hours (D-011, the user 2026-12-23). Started already: the same answer, nothing sent again. 409 `{message: "no_stops"}`: nothing to deliver today.
  - `POST /api/route/orders/{id}/delivered`, multipart `photo` (JPEG, PNG or WebP, at most 2 MB) → 200, the route. The order becomes "delivered". 422 `{errors: {photo: [required | photo_type | photo_size]}}`.
  - `POST /api/route/orders/{id}/problem` `{problem: "no_answer" | "other", note}` (`note` optional, at most 500 characters) → 200, the route. The order becomes "unfulfilled" and the customer is emailed that it can be picked up at the shop today, once the courier is back, until closing (D-017, the user 2026-12-23); the note is not in the email. 422 `required` or `invalid`.
  - `GET /api/route/orders/{id}/photo` → 200, the delivery photo, `Cache-Control: no-store` | 404.
  - Marking: 404 when the order is not a stop of today's started route; 409 `{message: "done"}` when it was already marked (no undo, the user 2026-12-22). 401 | 403.
- **Rules:** one route a day (D-019); any courier account sees and works it. Photos are private (D-028). The order's status follows D-020.
- **Evidence:** backend/app/Http/Controllers/CourierController.php; backend/app/Services/CourierRoute.php; backend/tests/Feature/CourierApiTest.php; frontend/src/api.ts, frontend/src/pages/Courier.tsx (plan 16)
- **Source:** user (plan 16 approved 2026-12-22: the window, Navighează, no undo, the map tiles; 2026-12-23: the emails' wording) · confidence high
- **Confirmed:** 2026-12-23

### C-010 · Calendar API — the owner's month, what a change does to the orders, and one save for both
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), owner only: `GET /api/calendar`, `POST /api/calendar/preview`, `PUT /api/calendar`
- **Consumers:** the React SPA's calendar at `/calendar` (`frontend/src/pages/OwnerCalendar.tsx`, `CalendarOrders.tsx`)
- **Shape:**
  - A day: `{date, busy, closed, no_delivery, capacity: [{category, used, capacity, default}], deliveries, pickups, made}`. `capacity` has one entry per daily limit, in menu order, as on the production board (C-008): `prajituri` is the one shared with tarts and eclairs (D-009); `default` is the usual limit. `deliveries` and `pickups` are the numbers of the orders due that day, `made` of those made that day for the next one; delivered, picked-up and cancelled orders are left out.
  - `GET /api/calendar?month=2027-02` → 200 `{month, today, last_date, notice_days, busy_notice_days, days, waiting}`. `waiting` are the orders whose customers have not answered yet, the soonest first: `{order, name, phone, from, date, answer_until}`, `from` the day it was for and `date` the proposed one. Without `month`, the current one. `days` are the whole month and the 61 days after it, so that a range starting in it is complete, but not past `last_date`, a year from today. 422 `{errors: {month: ["invalid"]}}`: a month before this one or after the one of `last_date`.
  - `PUT /api/calendar` `{notice_days?, busy_notice_days?, days: [{date, busy?, closed?, no_delivery?, capacity?: {cake?, prajituri?, saratele?, bucata?}}], moves?: [{order, date}], pickups?: [order]}` → 200 `{notice_days, busy_notice_days, days, waiting?}`: the days sent and those the orders left or went to, as they are now; `waiting` when days were sent. `moves` are all the orders that move, each with its new day, and `pickups` the deliveries that become pickups, as the owner saw them. Everything is saved, the orders moved and the emails queued, or nothing. A day sent with only its `date` has to fit its capacity. What is left out stays as it is, and the screen sends only what the owner changed: one opened before another save does not undo it (the user 2026-12-27).
  - `POST /api/calendar/preview`, the same body without `pickups`; here `moves` are only the days the owner chose → 200 with the *plan*, nothing saved: `{moves, pickups, making, no_date, collect}` (D-024).
    - `moves`: `{order, fulfilment, zone, items: [{name, weight_g, boxes, pieces}], from, reason, date, options: [{date, from, to, answer_until}]}`; `reason` as `proposal.reason` in C-007, `date` the proposed day (the owner's, while it is still free), `options` every free day with its hours and the customer's last day to answer.
    - `pickups`: `{order, fulfilment, zone, items, date, from, to}`, deliveries already being made that become pickups that day (Q-023), with the pickup hours.
    - `making` and `no_date`: `{order, date}`, already being made on a day to be closed, or without another free day in the next 60. While there is one, nothing can be saved.
    - `collect`: `{orders, date, was, until}`, how many orders ready since `date` can now be collected until `until` instead of `was`, because that day is closed (D-020).
  - 409 `{message: "has_orders", days, ...plan}`: the orders are no longer the ones in `moves` and `pickups`, or one cannot be moved. `days` are the days sent that orders need, as they are now, and the plan is what saving would do now.
  - 422 `{errors: {field: [code]}}`, code `required`, `invalid` or `max`: a day in `moves` is one of the next 60; the notice is 1 to 60 days; at most 62 days, each once, from today to `last_date`; a limit is 1 to double the default (D-009). 401 | 403.
- **Rules:** the server holds each changed day and the day before it while it checks and saves (PATTERN-003), and the production days of the moves. Which orders move, and where to, is the server's (D-024); an order takes its place on the proposed day at once. Answers with names and phones are `Cache-Control: private, no-store`.
- **Evidence:** backend/app/Http/Controllers/OwnerCalendarController.php; backend/app/Services/ChangeCalendar.php; backend/app/Services/RescheduleOrders.php; backend/app/Services/Feasibility.php (`calendar`, `places`); backend/tests/Feature/OwnerCalendarApiTest.php, backend/tests/Feature/RescheduleOrdersTest.php; frontend/src/api.ts, frontend/src/pages/OwnerCalendar.tsx (plans 12 and 17)
- **Source:** user (plan 12 approved 2026-12-27: the year ahead, 62 days, the notice's limits; plan 17 approved 2026-12-27: the proposals instead of the refusal) · confidence high
- **Confirmed:** 2026-12-28

### C-011 · Reports API — the owner's three reports for a month
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), owner only: `GET /api/reports`
- **Consumers:** the React SPA's reports at `/rapoarte` (`frontend/src/pages/Reports.tsx`)
- **Shape:** `GET /api/reports?month=2027-01` → 200 `{month, first_month, last_month, products, load, deliveries}`. Without `month`, the current one.
  - `products`: `[{id, name, orders, weight_g, boxes, pieces}]`, the orders delivered or picked up in the month, the product in the most orders first; one of the three quantities is a number, the others null. The same product twice in an order is one order; a hidden product is there too.
  - `load`: `[{date, capacity: [{category, used, capacity}]}]`, the month's production days with something made on them, in order; `capacity` as on the production board (C-008), without the simulated orders.
  - `deliveries`: `{on_time, late, early, failed, unmarked}`, the month's deliveries: made inside the window (its last minute included), after it, before it; not delivered (D-017), also when picked up later; and those of past days that the courier never marked. Today's and later ones not marked yet are in none.
  - 422 `{errors: {month: ["invalid"]}}`: a month before `first_month` (12 months back) or after `last_month` (the one of the last day customers can order for, D-026). 401 | 403.
- **Rules:** cancelled and simulated orders count in none of the three (D-027). Only totals: no customer, address or amount in lei.
- **Evidence:** backend/app/Http/Controllers/ReportsController.php; backend/app/Services/Feasibility.php (`loadByDay`); backend/tests/Feature/ReportsApiTest.php (plan 18)
- **Source:** user (plan 18 approved 2026-12-30) · confidence high
- **Confirmed:** 2026-12-30

## Consumed

## External
<!-- Map tiles (plan 16: images from tile.openstreetmap.org, D-007) and notifications: add when built (D-023). -->

### C-006 · Nominatim — OpenStreetMap's address search
- **Status:** approved
- **Interface:** HTTP `GET https://nominatim.openstreetmap.org/search`, public server, no key (D-007). Called only from the backend.
- **Sent:** `q` (the street and the town only: no house number, flat, phone or email; other words typed in the field do go), `format=jsonv2`, `addressdetails=1`, `layer=address`, `countrycodes=ro`, `viewbox`, `accept-language=ro`, `limit=5`, and the User-Agent `cake-ordering-web/1.0`.
- **Relied on:** a list of places with `lat`, `lon`, `place_rank` (26 and over is a street) and `address` (`road`, `village`, `town`, `city`); an empty list when nothing matches.
- **Policy** (https://operations.osmfoundation.org/policies/nominatim/, read 2026-12-16): at most 1 request a second for the whole app; a User-Agent that identifies the app; results cached; no search while typing; visible OpenStreetMap credit; no personal data; the service must be changeable without a release (`NOMINATIM_URL`). It may change or refuse us without notice: the app then answers `unavailable` (C-005).
- **Evidence:** backend/app/Services/AddressLookup.php, backend/config/services.php; checked by hand against the real service 2026-12-16
- **Source:** user (plan 8 approved 2026-12-16) · confidence high
- **Confirmed:** 2026-12-16
