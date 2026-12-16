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
  - `POST /api/register` `{name, email, password, age_confirmed}` → 201 `{id, name, email, role: "customer"}`, logged in at once with a new session id (no email confirmation) | 422 `{message, errors: {field: [code]}}` with codes, never sentences (D-005): `required`, `email`, `max`, `taken` (email), `accepted` (age_confirmed, D-021), and for the password `min`, `mixed`, `numbers`, `symbols` (D-036) | 429 (more than 5 sign-ups per minute per IP) | 403 (not from the SPA's origin) | 419 (CSRF token missing or wrong). The role is always `customer`; a `role` in the input is ignored.
  - `POST /api/login` `{email, password}` → 200 `{id, name, email, role}` | 422 `{message, errors}` (same message for an unknown email and a wrong password) | 429 (more than 5 attempts per minute per email and IP) | 403 (not from the SPA's origin) | 419 (CSRF token missing or wrong).
  - `GET /api/me` → 200 `{id, name, email, role}` | 401.
  - `POST /api/logout` → 204 | 401.
  - `role` is one of `customer`, `confectioner`, `courier`, `owner`.
  - The email is trimmed and lowercased at sign-up and at login.
- **Rules:** requests must come from an origin in SANCTUM_STATEFUL_DOMAINS and send cookies (`credentials: include`). Routes for one role use the `role:<roles>` middleware and return 403 to others.
- **Evidence:** backend/routes/api.php:9, backend/app/Http/Controllers/AuthController.php, backend/tests/Feature/AuthTest.php
- **Source:** user (plan 3 approved 2026-12-05; sign-up with plan 5, 2026-12-14) · confidence high
- **Confirmed:** 2026-12-14

### C-003 · Catalog API — the products on sale and the estimate of one item
- **Status:** approved
- **Interface:** HTTP, public (guests included, no session needed): `GET /api/catalog`, `GET /api/catalog/{id}/estimate`
- **Consumers:** the React SPA (`frontend/src/api.ts`)
- **Shape:**
  - `GET /api/catalog` → 200 `{notice_days, busy_notice_days, products: [{id, category, unit, name, description, price_per_100g, box_weight_g, photo_url}]}`. `category` is `cake`, `prajituri`, `tarte` or `eclere`; `unit` is `cake` or `box`; money is lei as a string with 2 decimals (`"12.50"`); `description`, `box_weight_g` and `photo_url` may be null. Only active products; a box product without a weight is left out (D-032). Sorted by category position, then product position. Names and descriptions are Romanian only (D-030).
  - `GET /api/catalog/{id}/estimate?weight_g=2000&figurines=1` (a cake) or `?boxes=2` (a box) → 200 `{price_per_100g, extras, estimate}` in lei | 422 `{message, errors: {field: [code]}}` with the codes `cake_weight`, `box_count`, `box_options` | 404 (unknown, inactive or not orderable) | 429 (more than 60 a minute per IP).
- **Rules:** the estimate is computed on the server by the same code that prices an order (`OrderPricing`, D-012, D-032, D-034); the client never sends a price. Read-only: nothing is stored.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/CatalogController.php:22, backend/tests/Feature/CatalogTest.php, frontend/src/api.ts
- **Source:** user (plan 6 approved 2026-12-14) · confidence high
- **Confirmed:** 2026-12-14

### C-004 · Menu API — the owner's products, prices and photos
- **Status:** approved
- **Interface:** HTTP, cookie session (D-004), owner only: `GET /api/menu`, `POST /api/menu`, `PUT /api/menu/{id}`, `POST /api/menu/{id}/photo`
- **Consumers:** the React SPA (`frontend/src/api.ts`)
- **Shape:** a *product* is the C-003 product plus `active` (boolean). Errors are 422 `{message, errors: {field: [code]}}` with codes, never sentences, as in C-002.
  - `GET /api/menu` → 200 `{products: [product]}`: every product, hidden ones and boxes without a weight included, in catalog order.
  - `POST /api/menu` with `{category, name, description, price_per_100g, box_weight_g, active}` → 201 product, last in its category.
  - `PUT /api/menu/{id}` with the same fields but `category` → 200 product. `description` may be null or left out (both empty it); `box_weight_g` is null or left out for a cake. 404 for an unknown product.
  - `POST /api/menu/{id}/photo`, multipart, field `photo` → 200 product with its new `photo_url`.
  - Money is a string in lei with a point and at most 2 decimals (`"12.5"`), sent back with 2. Codes: `category`: `required`, `category`, `fixed` (sent in a `PUT`); `name`: `required`, `max`; `description`: `max`; `price_per_100g`: `required`, `price`; `box_weight_g`: `required`, `box_weight` (not a whole number from 1 to 100000, or sent for a cake); `active`: `required`; `photo`: `required`, `photo_type`, `photo_size`.
- **Rules:** 401 for a guest, 403 for any role but the owner. The category cannot be changed by `PUT` (D-038). Photos follow D-039. C-003 does not change.
- **Evidence:** backend/routes/api.php, backend/app/Http/Controllers/MenuController.php, backend/tests/Feature/MenuTest.php, frontend/src/api.ts
- **Source:** user (plan 7 approved 2026-12-16) · confidence high

## Consumed

## External
<!-- Geocoding / map, distance source, notifications: add when chosen (Q-009, Q-010). -->
