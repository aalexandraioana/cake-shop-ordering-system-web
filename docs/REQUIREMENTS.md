# Requirements · P34 · traceability

One row per must, technical requirement, twist rule and Definition of Done item from the
P34 sheet (`catalog-de-proiecte-web.md` → "P34 · Cofetărie / florărie"), and per common
requirement from section 2 of the catalog.

**This file is also the project's task list:** it replaces a separate `TODO.md`. Every row
that is not OK is work still to do. The order and dates of the work are in [PLAN.md](PLAN.md).

**Status:** `TODO` nothing built · `PARTIAL` some of it built and tested · `OK` built, wired
to a route and a screen, with a test. A row is OK only with a test name and a file:line.
For a requirement about a document or the repo, the test is the check named (a CI job, a
script or a command).

Where the shop's answers changed the brief, the row says so and links the decision. Those
differences are decisions, not gaps.

Live URL: https://cake-shop-ordering.swedencentral.cloudapp.azure.com

## Musts (P34 "Cerințe funcționale")

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| M-01 | Catalog of configurable products, price computed from the options, reference photos uploaded by the customer ("mărime, blat, cremă, mesaj, culori"). Adapted: standard products only; a cake takes weight 1.5–4 kg, message, figurines or a special design, a photo and notes; no sponge, cream or colour choices | D-010, D-012, D-018, D-019, Q-017 (product list and prices), DS-cake-catalog, DS-cake-order, C-003, D-037, DS-cake-box, D-038, D-039, C-004, DS-cake-products | PARTIAL: the catalog, the cake and box pages and the server's estimate are built; the reference photo is kept in the browser until checkout uploads it (plan 9); the owner adds and edits the products, prices and photos at `/produse` (C-004); the real menu is still to come (Q-017) | `backend/app/Http/Controllers/CatalogController.php:34`, `backend/app/Http/Controllers/MenuController.php`, `frontend/src/pages/Catalog.tsx`, `frontend/src/pages/Product.tsx`, `frontend/src/pages/Products.tsx` | `MenuTest` (25 tests, e.g. `test_a_price_change_leaves_the_orders_already_placed_as_they_were`), `CatalogTest::test_a_cake_estimate_follows_the_weight_and_the_figurines`, `CatalogTest::test_a_box_estimate_follows_the_box_weight_and_the_number_of_boxes`, `Product.test.tsx`: "shows the estimate the server computed, and asks again when the weight or figurines change (D-012)", "accepts a JPEG, PNG or WebP photo up to 10 MB and keeps it with the cake (D-037)" | the catalog on the live site (empty until the menu is entered) |
| M-02 | An order has a date and a delivery or pickup window, computed from the production time and the day's capacity; the customer sees only feasible dates | D-008, D-009, D-011, D-018, DS-cake-order | TODO | | | |
| M-03 | Daily capacity per category, closed days, raised holiday capacity; a full day is refused with an alternative | D-008, D-009, DS-cake-owner-calendar | TODO | | | |
| M-04 | Production board: what is made today and tomorrow, by deadline, with a checklist per order | D-009, D-014, DS-cake-production | TODO | | | |
| M-05 | Delivery zones (polygons on the map) with fees and windows; the address is checked to be in a zone; a limit of orders per window per zone. Adapted: the zones are the localities' official boundaries, free delivery, the same windows in every zone, the limit is per window | D-002, D-007, D-011, D-019, D-033 | PARTIAL: the three zones (Sibiu, Șelimbăr, Cisnădie) are seeded from the committed OpenStreetMap boundaries, each its largest part only (D-033), and an address can be checked against them (T-01); no address check in an order, no windows, no per-window limit, no map yet | `backend/database/seeders/DeliveryZonesSeeder.php:47`, `backend/app/Models/DeliveryZone.php:34`, `backend/database/data/README.md` | `DeliveryZonesSeederTest::test_it_creates_the_three_zones_with_their_relation_and_closed_rings`, `DeliveryZonesSeederTest::test_each_zone_keeps_only_its_largest_part`, `DeliveryZonesSeederTest::test_real_points_inside_each_zone_are_found_in_that_zone`, `DeliveryZonesSeederTest::test_points_outside_all_three_zones_are_in_no_zone` | |
| M-06 | Courier app (mobile first): the day's list, an ordered route, navigation, delivered with a photo, problems ("nu răspunde") | D-007, D-011, D-017, D-021 ("Sună"), DS-cake-courier | TODO | | | |
| M-07 | Notifications: confirmation, "e în producție", "curierul e pe drum" with an estimated time | D-013 ("in production" on the morning of the production day), D-020 | TODO | | | |
| M-08 | Reports: orders per product, load per day, deliveries on time. Roles: customer, confectioner, courier, owner | D-014, D-019, C-002 | PARTIAL: the four roles and the server-side role check exist; no reports | `backend/app/Http/Middleware/EnsureRole.php:17` | `RoleGuardTest::test_a_customer_is_forbidden_on_an_owner_only_route`, `UserRoleConstraintTest::test_the_database_rejects_a_role_outside_the_four` | log in as each test account |

## Specific technical requirements (P34 "Cerințe tehnice specifice")

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| T-01 | The address is checked geometrically (point in polygon) after geocoding, with a cache | D-002, D-007, D-033, D-040 | PARTIAL: the point-in-polygon check exists and is tested (holes, several parts, boundary inside); a typed address is geocoded by its street and town, once (cache), at most one request a second, then placed in its zone; served by POST /api/address-check (C-005), but no screen uses it and an order does not check it yet (plan 9) | `backend/app/Support/PointInPolygon.php:15`, `backend/app/Services/AddressLookup.php:47`, `backend/app/Services/AddressLookup.php:132`, `backend/app/Models/DeliveryZone.php:34` | `PointInPolygonTest` (8 tests, e.g. `test_a_point_on_an_edge_or_a_vertex_is_inside`), `DeliveryZoneTest::test_the_zone_containing_a_point_is_found_or_none`, `AddressCheckTest::test_an_address_is_placed_in_its_zone_or_in_none`, `AddressCheckTest::test_an_address_is_looked_up_once_whatever_its_numbers`, `AddressCheckTest::test_two_new_addresses_are_at_least_a_second_apart_under_the_database_lock` | |
| T-02 | The route order is our own heuristic (nearest neighbour + 2-opt or similar) over real or estimated distances, within the windows; tested on the real addresses | D-007, D-011, Q-018 (real addresses) | TODO | | | |
| T-03 | Capacity is checked in a transaction when an order is placed: two simultaneous orders cannot exceed the limit (test) | D-009, D-034, PATTERN-003 | PARTIAL: the order is checked and written while the production day's `calendar_days` row is locked; services only; wired to POST /api/orders and a screen in plan 9 | `backend/app/Services/PlaceOrder.php:64` | `SimultaneousOrdersTest::test_two_simultaneous_orders_for_the_last_cake_place_exactly_one` | |
| T-04 | Price and available dates are computed on the server (test that a customer cannot send an invalid date or a changed price) | D-008, D-012, D-026, D-032, D-034 | PARTIAL: the estimate, units, status and production date are set by the server, input values ignored; dates are checked for notice, horizon, Mondays, closed and no-delivery days and capacity; services only; wired to POST /api/orders and a screen in plan 9 | `backend/app/Services/OrderPricing.php:25`, `backend/app/Services/Feasibility.php:31`, `backend/app/Services/Feasibility.php:66`, `backend/app/Services/PlaceOrder.php:32` | `PlaceOrderServerValuesTest::test_the_server_sets_prices_units_status_production_date_and_owner`, `PlaceOrderServerValuesTest::test_a_refused_order_writes_nothing`, `OrderPricingTest::test_a_cake_costs_its_price_per_100_g_times_its_weight`, `FeasibilityTest::test_feasible_dates_lists_every_feasible_date_in_the_horizon` | |

## Twist: 8 March (P34 "Twist")

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| W-01 | Capacity is counted in units, not orders. Adapted: every cake of 1.5–4 kg is 1 unit, a box is 1 unit (the shop's answer, INTERVIEW.md Q19) | D-009, REJECTED.md 2026-12-10 | PARTIAL: units per item and per category, against the day's capacity or the category default; services only; wired to POST /api/orders and a screen in plan 9 | `backend/app/Services/OrderPricing.php:62`, `backend/app/Services/Feasibility.php:117` | `CapacityUnitsTest::test_a_cake_is_one_unit_whatever_its_weight_and_n_boxes_are_n_units`, `CapacityLimitTest::test_the_21st_cake_of_a_day_is_refused_with_later_dates_but_a_box_still_fits` | |
| W-02 | An order uses capacity on its production day, not its delivery day. Adapted: every product is made the day before delivery | D-009 | PARTIAL: the production day is the fulfilment day − 1, and capacity is read and locked on it; services only; wired to POST /api/orders and a screen in plan 9 | `backend/app/Services/PlaceOrder.php:59`, `backend/app/Services/Feasibility.php:88` | `CapacityUnitsTest::test_an_order_uses_the_capacity_of_the_day_before_its_fulfilment` | |
| W-03 | Delivery windows have a capacity (at most N deliveries per window) | D-011 | TODO | | | |
| W-04 | A perishable product's maximum time in the car limits the route order (2 hours) | D-011 | TODO | | | |
| W-05 | When the owner changes capacity or closes a day, the app recalculates which orders stay feasible and proposes new dates instead of cancelling | D-009, Q-020, DS-cake-owner-calendar | TODO | | | |
| W-06 | When the courier is ill, the app recalculates that day's deliveries and proposes reschedules | D-008 (no-delivery days), Q-020, Q-023 (open: what the shop does that day) | TODO | | | |

## Definition of Done (P34)

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| DOD-01 | The real week of orders is in the system on the live site; a new order gets only feasible dates | Q-018 (open: ORDERS.md), D-008, D-009 | TODO | | | |
| DOD-02 | Capacity in units, on the production day, has at least 6 tests, including simultaneous orders | D-009, D-034 | PARTIAL: 7 capacity tests, including two simultaneous orders in separate processes; services only; wired to POST /api/orders and a screen in plan 9 | `backend/app/Services/Feasibility.php:31`, `backend/app/Services/PlaceOrder.php:64` | `CapacityUnitsTest` (2), `CapacityLimitTest` (4), `SimultaneousOrdersTest::test_two_simultaneous_orders_for_the_last_cake_place_exactly_one` | |
| DOD-03 | The courier's route respects the windows and perishability on the real addresses (test) | D-011, Q-018 | TODO | | | |
| DOD-04 | The courier app works on a phone, with a photo at delivery | D-017, DS-cake-courier | TODO | | | |
| DOD-05 | The owner simulated 8 March in the app; the conclusion is in INTERVIEW.md. Adapted: 8 March 2027 is a Monday, when the shop is closed; the simulation runs on Sunday 7 March | Q-021 | TODO | | | |

## Human input (P34 "Input uman obligatoriu")

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| H-01 | Interview with the owner, dated, with consent: what can be customised, production time, orders per day, delivery, transport, holidays | Q-001 | PARTIAL: interview done; the 8 March conclusion and the demo feedback are still to come | `INTERVIEW.md` | `ls INTERVIEW.md` | |
| H-02 | A real week of anonymized orders and the delivery zones (ORDERS.md) | Q-018 (open) | TODO | | | |

## Common requirements (catalog section 2 and the minimum conditions)

| ID | Requirement | Decisions | Status | Code | Test | Live proof |
|---|---|---|---|---|---|---|
| CR-01 | Agentic setup: AGENTS.md, CLAUDE.md, CONTEXT.md, the ledger in docs/agents; `ledger-lint.py` passes | | OK | `docs/agents/tools/ledger-lint.py` | CI job `ledger` (`.github/workflows/ci.yml:160`) | |
| CR-02 | Backend API with documented routes (OpenAPI or API.md) and a C- entry linking to the docs | C-001, C-002 | PARTIAL: C-001 and C-002 recorded; no API docs yet | `backend/routes/api.php` | `HealthTest`, `AuthTest` | `GET /api/health` |
| CR-03 | Relational database with versioned migrations and a seed of real data; at least 6 tables with real relations | D-002, Q-017, Q-018 | PARTIAL: the data model is in place (13 tables with real relations and constraints) and seeds the categories and settings; real data waits for Q-017 and Q-018 | `backend/database/migrations/2026_12_11_*`, `backend/database/seeders/CategoriesSeeder.php`, `docs/agents/ARCHITECTURE.md` (Data model) | `OrderConstraintTest`, `OrderItemConstraintTest`, `RelationsTest`, `ReferenceDataSeederTest`, `MigrationRollbackTest` | |
| CR-04 | Docker Compose: `docker compose up` starts the database and every service | D-003 | OK | `docker-compose.yml` | `TestDatabaseTest::test_tests_run_on_the_app_test_database`; CI job `prod-check` (`.github/workflows/ci.yml:92`) | |
| CR-05 | Auth: at least 2 roles with different permissions, hashed passwords, sessions, routes protected on the server | D-004, D-014, D-021, D-036, C-002 | OK | `backend/app/Http/Middleware/EnsureRole.php:17`, `backend/app/Models/User.php:31`, `backend/app/Http/Controllers/AuthController.php:34` (sign-up: always a customer) | `RoleGuardTest::test_a_customer_is_forbidden_on_an_owner_only_route`, `AuthTest::test_correct_credentials_log_the_user_in_and_return_them`, `RegisterTest::test_a_role_in_the_input_is_ignored` | log in as `owner@cake.test` |
| CR-06 | Server validation for every input, useful error messages, protection against SQL injection and XSS | D-005, D-021, D-036, C-002 | PARTIAL: login and sign-up (fields, unique email, age confirmation, password strength), errors returned as codes and shown in RO/EN; the inputs of later screens come with them | `backend/app/Http/Controllers/AuthController.php:34`, `frontend/src/pages/SignUp.tsx` | `AuthTest::test_missing_or_invalid_fields_return_field_errors`, `RegisterTest::test_missing_and_invalid_fields_return_codes_not_sentences`, `RegisterTest::test_a_weak_password_is_refused_with_the_rules_it_breaks`, `SignUp.test.tsx`: "says so when the email already has an account" | |
| CR-07 | At least 10 relevant tests (unit + integration), at least 4 on the business rules / twist | | PARTIAL: 219 backend and 114 frontend tests; 25 on capacity, feasibility and price (plan 2), not yet behind a route; the zones (plan 3) and the address check (plan 8) behind POST /api/address-check | `backend/tests/`, `frontend/src/` | CI jobs `backend` and `frontend` | |
| CR-08 | CI on GitHub Actions runs the tests and `ledger-lint.py` on every push | D-006 | OK | `.github/workflows/ci.yml:4` | CI jobs `backend` (`ci.yml:56`), `frontend` (`ci.yml:82`), `ledger` (`ci.yml:160`) | |
| CR-09 | Live on a public HTTPS URL | D-003, D-006 | OK | `.github/workflows/deploy.yml:80` | `scripts/smoke.sh` (23 PASS on the last deploy) | the live URL |
| CR-10 | Public GitHub repo; at least 25 commits on at least 8 different days, descriptive messages | | PARTIAL: 89 commits on 6 days | | `git log --format=%ad --date=short \| sort -u \| wc -l` | |
| CR-11 | README.md: what the app does, local run in 5 minutes, environment variables, an architecture diagram, what is done and what is not | | OK | `README.md` | `ls README.md` | |
| CR-12 | SUBMISSION.md with the Definition of Done self-check (written by the student) | | TODO | | | |
| CR-13 | At least 8 approved D- decisions in docs/agents/DECISIONS.md | | OK: 17 approved | `docs/agents/DECISIONS.md` | CI job `ledger` (`ci.yml:160`) | |
| CR-14 | AI_LOG.md, at least 10 entries (written by the student) | | OK | `AI_LOG.md` | `grep -c '^## ' AI_LOG.md` | |
| CR-15 | Responsive and accessible: keyboard navigation, labelled inputs, decent contrast | D-015, D-016, D-035, PATTERN-001 | PARTIAL: the login and sign-up screens, the app shell (header per role, account and mobile menus with Escape and focus return, labelled nav with the current page marked, one h1 per page, 390 to 1440 px), the catalog and the product pages (labelled fields, steppers with labelled buttons, the estimate announced politely); the other screens come in later plans | `frontend/src/pages/Login.tsx`, `frontend/src/components/AppHeader.tsx:14`, `frontend/src/App.tsx:16` | `Login.test.tsx`: "labels the email and password inputs"; `AppHeader.test.tsx`: "opens the account menu with the keyboard and closes it with Escape, returning the focus"; `App.test.tsx`: "marks the current page in the nav, keeps one h1, and the back button returns to the previous page" | the login page and the header on a phone |
| CR-16 | Secrets in .env, never in the repo | | OK | `.gitignore:3` | `git ls-files \| grep -E '(^\|/)\.env$'` (no output) | |
