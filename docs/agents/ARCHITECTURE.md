# Architecture — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
A Laravel REST API (D-001) over PostgreSQL (D-002) serves a React SPA, bilingual
RO/EN (D-005), for four roles: customer, confectioner, courier (mobile-first) and owner.
Production runs on an Azure VM with Docker Compose and Caddy (D-003; the stack is
built and checked in CI and deployed to the VM by D-006). Live at https://cake-shop-ordering.swedencentral.cloudapp.azure.com. Today: local dev stack, the health endpoint, session login and roles, the login page in the approved design (DS-cake-login), the app shell (DS-cake-shell: react-router with fixed Romanian paths and a header per role, D-035), the data model (13 tables, below) with its seed of categories and settings, and the capacity core: pricing, feasible dates and placing an order under a lock, as services in `backend/app/Services/` behind the orders API (C-007). The three delivery zones (D-019, D-033) are seeded from the committed OpenStreetMap boundaries (`backend/database/data/`, ODbL) with the point-in-polygon check in PHP (D-002, `App\Support\PointInPolygon`). The catalog, the product pages, the owner's menu (DS-cake-products), the checkout (DS-cake-checkout), "Comenzile mele" (DS-cake-my-orders), the production board (DS-cake-production), the courier's route (DS-cake-courier, its map from OpenStreetMap tiles with Leaflet, loaded only on that page), the owner's calendar (DS-cake-owner-calendar) and the owner's reports (DS-cake-reports) are built.

```text
browser ──▶ frontend (Vite dev server :5173) ──/api, /sanctum──▶ backend (Laravel, artisan serve :8000) ──SQL──▶ db (PostgreSQL 16)
           serves the React SPA; proxies API calls, so the browser sees one origin (D-004)
                  routes/api.php: GET /api/health (C-001), login/me/logout (C-002), catalog (C-003), menu (C-004), address check (C-005), orders (C-007), production board and pickups (C-008)
```

Production (`docker-compose.prod.yml`):

```text
browser ──HTTPS──▶ web (Caddy: TLS, security headers)
                    ├─ /api/*, /sanctum/*, /up ──FastCGI──▶ app (php-fpm, Laravel) ──SQL──▶ db (PostgreSQL 16, volume pgdata)
                    ├─ /storage/* ──▶ the product photos (volume product_photos, read-only here; app writes it, D-039)
                    └─ everything else ──▶ the built SPA (/srv/spa, index.html fallback)
                   worker (queue:work) and scheduler (schedule:work): same image as app, same db
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| frontend | `frontend/` | React SPA: `api.ts` (C-002, C-003 and C-004 client), `resizePhoto.ts` (product photos made smaller before upload, D-039), `routes.ts` (paths, roles and start pages, D-035), `basket.tsx` (the order being built, in `localStorage`; its photos in IndexedDB via `photos.ts`, D-037), `components/AppHeader` (DS-cake-shell), `pages/`, `i18n/` (D-005), `styles/` (design tokens shared with the mocks, PATTERN-001); fonts from @fontsource (D-015); theme follows the device (D-016) | backend, through the dev proxy |
| backend | `backend/` | REST API under `/api` | db |
| web (prod) | `deploy/Dockerfile.web`, `deploy/Caddyfile` | HTTPS, headers, SPA files, FastCGI to app | app |
| app, worker, scheduler (prod) | `backend/Dockerfile` target `prod` | php-fpm; queue worker; scheduler | db |
| db | `docker-compose.yml` service `db` | all app data; `app_test` for tests | — |

## Data flow
1. Health: `GET /api/health` → `HealthController` runs `select 1` → 200 ok, or 503 when the query fails (C-001).
2. Login (D-004, C-002): SPA (`App` checks `GET /api/me` on load; `Login` calls `api.login`) → `GET /sanctum/csrf-cookie` (XSRF-TOKEN cookie) → `POST /api/login` with `X-XSRF-TOKEN` → Sanctum marks the request stateful (Origin in SANCTUM_STATEFUL_DOMAINS) → `AuthController@login`: rate limit `login`, `Auth::attempt`, new session id → session row in `sessions`, cookie to the browser.
2a. Sign-up (C-002, D-021, D-036): `SignUp` calls `api.register` → `GET /sanctum/csrf-cookie` → `POST /api/register` (throttle `register`, 5 a minute per IP) → `AuthController@register`: validation with error codes, email lowercased, a new user forced to `customer`, logged in, new session id → `201` with the user, `email_verified: false`, and a confirmation email queued (`User::sendEmailVerificationNotification` → `App\Mail\VerifyEmail`).
2b. Confirming the email (C-002, D-021, plan 10b): the link `APP_URL/confirmare-email?id&hash&expires&signature` (a 24-hour signed route, relative so the proxy's host does not matter) opens `ConfirmEmail` → `POST /api/email/verify/{id}/{hash}` (throttle `verify-link`, 10 a minute per IP; no login needed) → `EmailVerificationController@verify`: signature, then the hash of the address → `204`, or `403 invalid_link`. `POST /api/email/resend` (throttle `verify-resend`: 1 a minute and 5 a day per user). The middleware `email-confirmed` (`EnsureEmailConfirmed`) answers `403 unverified` on placing, changing and cancelling an order; the preview stays open. Staff, test accounts and accounts made before plan 10b count as confirmed.
2b. Catalog (C-003): `Catalog` and `Product` call `api.catalog` → `GET /api/catalog` (public) → `CatalogController@index`: active products, boxes without a weight left out, in category then product order, with the notice days. The product page asks `GET /api/catalog/{id}/estimate` (throttle `catalog`, 60 a minute per IP) 600 ms after the last change, and once more after a 429's `Retry-After` → `OrderPricing::itemEstimate`, the same code that will price the order → `{price_per_100g, price_per_piece, extras, estimate}` (`?pieces=` for a single piece, priced each); nothing stored. "Adaugă în comandă" adds a line to the basket in the browser (no prices kept).
2c. The owner's menu (C-004, D-038): `Products` calls `api.menu`, `addProduct`, `updateProduct` → `MenuController` behind `role:owner`; what is saved shows in the catalog at once. A chosen photo is shrunk in the browser (`resizePhoto`) and, after the product is saved, sent with `uploadProductPhoto` → the content is checked, the file stored on the `public` disk under a random name, the old file deleted. If only the photo fails, the screen offers to send it again.
2d. The address check (C-005; asked by the checkout when the field is left, used again when a delivery is ordered): `POST /api/address-check`, customers only → `AddressLookup::find`: the typed text is reduced to its street and town (`streetAndTown`; numbers, flat and phone never leave the server) → `geocodes` → only for a new street, a place (at most 2 lookups at a time for the app and 1 per customer, otherwise `unavailable` at once, so waiting never takes most of the 5 php-fpm processes), then a turn (a cache lock, one request a second for the whole app, at most 5 s of waiting) and a request to Nominatim (C-006) → the first result that is a street → `DeliveryZone::containing` → saved. A street not found is remembered 7 days; a failure is not. The point is on the street, not at the house.
3. Authorised request: session cookie → `auth:sanctum` → optional `role:<roles>` (`EnsureRole`, 403 otherwise) → controller.
4. Placing an order (C-007), from the checkout at `/comanda` (`Checkout.tsx`: the photos shrunk in the browser; after no answer only the very same order, with the same `request_id`, can be sent again): `POST /api/orders/preview` → `OrderPricing::orderEstimate` and `Feasibility::days`, nothing stored. `POST /api/orders` → `OrderController@store` checks the fields and photos → `PlaceOrder::place`: an order already placed with the same `request_id` is returned → `orderEstimate` prices each item in integer bani (D-012, D-032) and refuses a hidden product or a wrong item → for a delivery, `AddressLookup` (2d) must find the street in a zone (D-040) → the photos are stored on the private `local` disk, all outside any lock → `DB::transaction`: insert the production day's `calendar_days` row if missing, then `SELECT … FOR UPDATE` on it (PATTERN-003) → `Feasibility::check`: notice, 60-day horizon, Monday, closed and no-delivery days, the window's 10 deliveries (D-011), for a delivery the day's route with its street (`App\Support\RoutePlanner`, plan 15: from the shop, nearest stop first then 2-opt, straight line × 1.3 at 25 km/h and 5 minutes a stop, every stop within 2 hours, else `window_full`; changing an order checks it too when the street changes), then the units used per category on the production day (every status but cancelled, D-034) against `day_capacities` or the category default; refused → `OrderNotFeasible` (a reason code, the full categories, later feasible dates), nothing is written and the photos are deleted → the order (confirmed, D-020) and its items with the price snapshot and units → commit, which releases the lock for the next order of that day.
   "Comenzile mele" (C-007) at `/comenzile-mele` (`MyOrders.tsx`): `GET /api/orders` → `MyOrdersController@index`; `POST /api/orders/{id}/cancel` → `CancelOrder`: locks the production day's row, then the order, checks the last day for changes (D-008) and sets `cancelled`, which gives the units and the delivery place back; an order already cancelled is returned as it is. A day proposed for an order (item 6) is answered here too: `POST /api/orders/{id}/accept` → `AcceptProposal` confirms the order, which already has its place there; changing or cancelling it answers the proposal as well.
   Changing an order: "Modifică" opens `/comanda?modifica=<id>`, where `GET /api/orders/{id}` loads it into the browser as the order being changed (`basket.tsx`, `cake.edit.v1`, with the customer's id: another customer at the same browser never sees it); the basket waits untouched and comes back after saving or giving up. `POST /api/orders/{id}` → `ChangeOrder`: looks up a new address, stores new photos, then holds the old and the new production day, the earlier first (`CalendarDay::hold`), the order and its lines; prices the lines (one left as it was keeps its price), checks the date without counting the order against itself, saves everything or nothing, then deletes the photos no longer used.
4a. Customer emails (D-013, D-023, D-030): `PlaceOrder` (a new order, not a repeated request), `ChangeOrder` (only when something saved differs) and `CancelOrder` (cancelled now, not before) queue `OrderEmail` after the transaction commits. The job holds only the order's id and the kind; the `worker` reads the order again and sends it through Brevo's SMTP (`MAIL_*` in the server `.env`). Locally `MAIL_MAILER=log` and `QUEUE_CONNECTION=sync`; in tests `array`/`Mail::fake`. A failed send is tried again after 1, 5 and 15 minutes (SMTP timeout 10 s, worker `--timeout=30`), then stays in `failed_jobs`; the order is not affected. The live site gets its Brevo login only once addresses are verified (Q-029).
5. The production board (C-008) at `/productie` (`Production.tsx`): `GET /api/production` → `ProductionController@index`: the orders whose production day is today or tomorrow, cancelled ones left out, sorted by hour, with each day's units used and capacity from `Feasibility::usage`, the numbers the checkout checks. A tick shows at once, is sent with `PUT /api/production/items/{id}` (`produced_at`, `message_done_at`, `figurines_done_at`) and is taken back if it could not be saved. The page asks again every minute while it is visible and when someone returns to it; an answer older than a tick is dropped. The owner's page also asks `GET /api/pickups` → `PickupController`; `PUT /api/pickups/{id}` locks the order's row, keeps the status before in `status_before_pickup` and puts it back on "Anulează", the same day only (D-025). An order not collected on its day stays in that list on the next open day (`Feasibility::collectableSince`, D-020).
   The clock: `orders:advance` runs every 5 minutes in the `scheduler` container and, from 10:00, puts today's production "in production" and today's pickups "ready for pickup", each with its email (D-013, D-026); it moves only what has not moved, so a missed run is made up for. At any hour it also cancels the orders whose proposed day got no answer by midnight before its production day (D-020).
6. The owner's calendar (C-010) at `/calendar` (`OwnerCalendar.tsx`): `GET /api/calendar` → `OwnerCalendarController@index` → `Feasibility::calendar`: each day's marks, what its limits have used (the numbers the checkout checks) and the orders that need it. Changes wait in the browser, which says what they would do; when they touch orders it asks `POST /api/calendar/preview` → `ChangeCalendar::preview` → `RescheduleOrders::plan`: which orders no longer fit (D-024), the nearest free day of each (`Feasibility::places`, the ones placed first before the others), the deliveries that become pickups (Q-023) and what cannot be saved. The owner can choose other days. `PUT /api/calendar` → `ChangeCalendar::change`, in one transaction: holds each changed day, the day before it (an order holds only its production day) and the production days of the moves, makes the plan again and refuses everything with a 409 and the new plan when it is not what the owner saw; otherwise saves the marks, the capacities and the notice, and `RescheduleOrders::carryOut` moves the orders, keeps each proposal in `reschedule_proposals` and queues the emails. The next order placed or changed is checked against them.
7. The owner's reports (C-011, D-019) at `/rapoarte` (`Reports.tsx`): `GET /api/reports?month=` → `ReportsController@index`: orders and quantity per product and the deliveries, by the day of delivery or pickup, and each production day's load from `Feasibility::loadByDay`, the production board's numbers without the simulated orders (D-027). Nothing is stored: each month is counted when it is asked for.

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| app data | PostgreSQL database `app`, volume `pgdata` | backend migrations | persists across restarts |
| test data | PostgreSQL database `app_test` | PHPUnit | created by `docker/postgres/init.sql` on a new volume |
| users and roles | table `users`, column `role` (CHECK: 4 values) | backend | one role per user (Q-014) |
| sessions | table `sessions` | Laravel session (database driver) | |
| the order being built | the browser: `localStorage` key `cake.basket.v1` (lines, no prices); reference photos in IndexedDB `cake-basket`/`photos` under each line's key | frontend `basket.tsx`, `photos.ts` | per browser, emptied at logout (D-037); sent and cleared at checkout |
| customers' reference photos | Laravel's `local` disk: `backend/storage/app/private/reference-photos/` locally, volume `customer_photos` in production, mounted by `app` and `scheduler` only | `PlaceOrder` | private, the path in `order_items.reference_photo_path`; opened only by the confectioner and the owner, through `GET /api/production/items/{id}/photo`, never cached (D-037, C-008); deleted by `photos:delete-old`, with the delivery photos, 30 days after the order ends (D-028); no backup |
| catalog | `categories` (5, seeded), `products` (the owner's menu, Q-017) | backend | prices in lei, `numeric(10,2)`; texts in Romanian (D-030) |
| product photos | Laravel's `public` disk: `backend/storage/app/public/products/` locally, volume `product_photos` in production | `MenuController` | public files, the path in `products.photo_path`; never customers' photos (D-039); no backup |
| shop settings and calendar | `shop_settings` (one row, seeded), `calendar_days`, `day_capacities` | backend | plain dates in Romanian time (D-029) |
| orders | `orders`, `order_items`, `reschedule_proposals` | backend | statuses D-020; production date = fulfilment date − 1 (D-009) |
| the production day's lock | one `calendar_days` row per production day, created on the first order | `PlaceOrder`, `ChangeOrder`, `CancelOrder`, `ChangeCalendar` (PATTERN-003) | every write that changes a day's load or capacity locks it first, so capacity checks run one at a time per day |
| zones and addresses | `delivery_zones` (3 rows seeded by `DeliveryZonesSeeder` from `backend/database/data/delivery-zones.geojson`; OpenStreetMap, ODbL, provenance in that folder's README), `geocodes` (the geocoding cache, D-007: one row per street and town, without house numbers; its zone is rechecked when a boundary changes) | backend | a zone is a multipolygon of [lng, lat] rings, holding only the unit's largest part (D-033: Sibiu's Păltiniș is not a zone); `DeliveryZone::contains` / `::containing` (boundary inside, D-033) |
| courier | `routes` (one a day), `route_stops` | backend | |

## Data model
Every rule the database can hold is a constraint, so a bug in the app cannot store a bad row
(tests: `backend/tests/Feature/*ConstraintTest.php`). Not shown: `users.role`, timestamps.

```mermaid
erDiagram
    users ||--o{ orders : places
    users ||--o{ routes : "drives (courier)"
    categories ||--o{ products : groups
    categories ||--o{ day_capacities : "capacity per day"
    categories |o--o{ categories : "shares its limit"
    calendar_days ||--o{ day_capacities : has
    delivery_zones ||--o{ geocodes : contains
    geocodes ||--o{ orders : "address of"
    orders ||--|{ order_items : holds
    products ||--o{ order_items : "ordered as"
    orders ||--o{ reschedule_proposals : "gets (one open at a time)"
    routes ||--o{ route_stops : "ordered stops"
    orders ||--o| route_stops : "delivered at"

    categories {
        string key "cake, prajituri, tarte, eclere, saratele, bucata"
        string unit "cake, box or piece"
        int default_capacity ">= 0"
        int capacity_category_id FK "shares that category's limit; null: its own (D-009)"
    }
    products {
        string name "Romanian"
        decimal price_per_100g "lei, > 0; null for a piece"
        decimal price_per_piece "lei, > 0; only for a piece"
        int box_weight_g
        string photo_path
        bool active
    }
    shop_settings {
        int id "= 1"
        int notice_days
        int busy_notice_days
    }
    calendar_days {
        date date PK
        bool is_busy
        bool is_closed
        bool is_no_delivery
    }
    day_capacities {
        date date FK
        int category_id FK
        int capacity ">= 0, unique per date and category"
    }
    delivery_zones {
        string name
        jsonb polygons "multipolygon, lng-lat"
    }
    geocodes {
        string query "unique"
        decimal lat
        decimal lng
        int zone_id "null: outside"
    }
    orders {
        string status "D-020 list"
        string fulfilment "delivery or pickup"
        date fulfilment_date
        date production_date "= fulfilment_date - 1"
        string address "required for delivery"
        string phone
        decimal estimate
        bool is_simulation
        uuid request_id "unique per user"
        bool pickup_instead "was a delivery (Q-023)"
    }
    order_items {
        int weight_g "1500-4000, step 100"
        int boxes ">= 1"
        int pieces ">= 1; exactly one of weight, boxes, pieces"
        decimal price_per_100g "or price_per_piece, exactly one"
        decimal price_per_piece
        decimal extras
        decimal estimate
        int units ">= 1"
    }
    reschedule_proposals {
        date original_date "the day it was for"
        date proposed_date
        string reason "closed, no_delivery, capacity"
        string status "open, accepted, declined"
    }
    routes {
        date date "unique"
        int courier_id FK
    }
    route_stops {
        int position ">= 1, unique per route"
        int order_id "unique"
        string photo_path
        string problem
    }
```

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| APP_KEY | root `.env` | backend | generated with `artisan key:generate --show` |
| APP_TIMEZONE | server `.env`; default in `config/app.php` | backend, scheduler | `Europe/Bucharest` (D-029) |
| DB_DATABASE, DB_USERNAME, DB_PASSWORD | root `.env` | db, backend | |
| DB_PORT, API_PORT | root `.env` | host port bindings (127.0.0.1 only) | |
| SANCTUM_STATEFUL_DOMAINS | compose default, root `.env` | backend | origins that get session login |
| WEB_PORT | root `.env` | frontend host port | the app at http://localhost:${WEB_PORT} |
| APP_DOMAIN, APP_URL, SESSION_SECURE_COOKIE, … | server `.env` (`.env.production.example`) | production stack | names only in the repo |
| IMAGE_TAG, HTTP_PORT, HTTPS_PORT, ENV_FILE | server `.env` | `docker-compose.prod.yml` | defaults: latest, 80, 443, .env; deploy.sh sets IMAGE_TAG |
| APP_DOMAIN, VM_USER, VM_KNOWN_HOSTS | GitHub environment `production` (variables) | deploy workflow | |
| VM_SSH_KEY, TEST_PASSWORD_* | GitHub environment `production` (secrets) | deploy workflow | |
| API_PROXY_TARGET | compose (`frontend`) | Vite dev proxy | default `http://backend:8000` |
| NOMINATIM_URL, NOMINATIM_USER_AGENT | server `.env`; defaults in `config/services.php` | `AddressLookup` | changes the lookup service without a release (C-006) |
| TEST_PASSWORD_OWNER, _CONFECTIONER, _COURIER, _CUSTOMER | root `.env` | TestAccountsSeeder (via `config/test_accounts.php`) | |
<!-- names only, never values -->

## Build, deploy, runtime
Local: `docker compose up -d` (AGENTS.md section 2).

Production images: `backend/Dockerfile` target `prod` (php:8.5-fpm, no dev packages, `www-data`, config and
routes cached at start, `expose_php` off) and `deploy/Dockerfile.web` (Node builds the SPA; `caddy:2` serves it).
Migrations and the seed (categories, settings, delivery zones, test accounts; each safe to re-run) run at deploy (`artisan migrate --force`, `db:seed --force`), never in
the entrypoint.

Deploy (D-006, `docs/DEPLOY.md`): `ci` green on a push to `main` → `.github/workflows/deploy.yml` builds both
images, pushes them to `ghcr.io/aalexandraioana/cake-shop-ordering-system-web/{backend,web}` (tags: SHA,
`latest`) → SSH to the VM with a key whose forced command is `/opt/cake/deploy.sh` → it fetches that commit's
`docker-compose.prod.yml`, pulls the SHA images, `up -d`, `migrate --force`, `db:seed --force` → `smoke.sh`
against `https://<APP_DOMAIN>`. Secrets: GitHub environment `production` and `/opt/cake/.env` only.

CI (`.github/workflows/ci.yml`, GitHub-hosted `ubuntu-latest`, on every push and pull request):
- `backend`: PHP 8.5 + `pdo_pgsql`, `composer install`, `pint --test`, `composer audit`, PHPUnit against a `postgres:16` service (`app_test`). No secrets: `APP_KEY` and the DB password are throwaway per run.
- `frontend`: Node 26, `npm ci`, oxlint, `tsc -b`, Vitest, `vite build`, `npm audit --audit-level=high`.
- `prod-check` (after backend and frontend): builds both production images, starts `docker-compose.prod.yml` with `APP_DOMAIN=localhost`, migrates, seeds, runs `scripts/smoke.sh https://localhost --insecure` and `scripts/test-photo-storage.sh` (a photo is served and survives a new app container; the scheduler deletes a customer's photo after 30 days), checks worker and scheduler stay up. Throwaway secrets, masked.
- `ledger`: `python3 docs/agents/tools/ledger-lint.py`.

## Boundaries
HTTPS and security headers at Caddy (`deploy/Caddyfile`: HSTS, CSP, nosniff, Referrer-Policy; no Server/X-Powered-By). Production runs with `APP_DEBUG=false` and Secure cookies. Login and roles: D-004 (session cookies, CSRF, one domain), `role:<roles>` middleware, the users.role CHECK constraint. Price, feasible dates and capacity are computed on the server (AGENTS.md section 4): `OrderPricing`, `Feasibility`, `PlaceOrder` in `backend/app/Services/`; their refusals carry codes, never text (D-005). Contracts go in CONTRACTS.md.
