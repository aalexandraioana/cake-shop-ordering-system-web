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

## Consumed

## External
<!-- Geocoding / map, distance source, notifications: add when chosen (Q-009, Q-010). -->
