# Cake shop ordering system · P34

An ordering system for a real cake shop: customers order standard products for a
feasible date and delivery window, the shop plans production against daily capacity,
and a courier delivers on an ordered route.

- **Live:** https://cake-shop-ordering.swedencentral.cloudapp.azure.com
- **Client:** cofetăria Doi Frați: interview with the owner on 2026-12-06,
  face to face, with consent to use the answers ([INTERVIEW.md](INTERVIEW.md)).
- **Test accounts:** `owner@cake.test`, `confectioner@cake.test`, `courier@cake.test`,
  `customer@cake.test`. Passwords are set in `.env` (`TEST_PASSWORD_*`), never in the repo.

## Scope
- The site sells the shop's standard products only: cakes, prăjituri, tarts, eclairs, sărățele and single pieces.
  Candy bars and event cakes are ordered in person or by phone ([D-010](docs/agents/DECISIONS.md)).
- A cake is ordered by weight (1.5–4 kg), with a free message, figurines or a special design,
  a reference photo and notes; the price is an estimate per 100 g, settled at the real weight (D-010, D-012).
- Single pieces are priced each, 1 to 300 a line, with notes only; their price is exact (D-012).
- An order holds one or more products; the customer orders from an account and pays at delivery or pickup, nothing online (D-018).
- Delivery is free, in fixed windows, inside the official boundaries of Sibiu, Șelimbăr and Cisnădie; pickup is any time in shop hours (D-011, D-019).
- The server computes the price, the feasible dates and the capacity; it never trusts the client.
- Roles: **customer**, **confectioner** (production board), **courier** (route on the phone,
  photo at delivery), **owner** (everything a confectioner can, plus the menu, capacity, the notice, busy, closed and no-delivery days, and reports) (D-008, D-014, D-019).
- Customer notifications by email (D-013).

## Personal variables
| Variable | Value | Decision |
|---|---|---|
| Shop, catalog, zones | cofetăria Doi Frați; cakes, prăjituri, tarts, eclairs; delivery to Sibiu, Șelimbăr and Cisnădie | D-010, D-011 |
| Capacity units | counted on the production day, the day before delivery; every cake of 1.5–4 kg counts as 1; default 20 cakes, 50 boxes of prăjituri, tarts and eclairs together, 50 boxes of sărățele, and 300 single pieces in total per day | D-009 |
| Window limits | 12:00–15:00 Tuesday–Saturday, 10:00–13:00 Sunday, none Monday; at most 10 deliveries per window and only as many as the route fits; at most 2 hours in the car | D-011 |
| Holidays | busy days (Christmas, Easter, 14 February, 1 and 8 March…) need 4 days' notice instead of 2, both values set by the owner; the owner can raise a day's capacity up to double and sets closed days; 8 March 2027 is a Monday, when the shop is closed, so it is simulated on Sunday 7 March | D-008, D-009, Q-021 |

The values come from the interview; the reasons are in [docs/agents/DECISIONS.md](docs/agents/DECISIONS.md).

## Stack
- Laravel 13 (PHP 8.5) REST API and a React 19 + TypeScript SPA built with Vite (D-001)
- PostgreSQL 16, without PostGIS (D-002)
- Sanctum session cookies on one domain, bcrypt passwords (D-004)
- Romanian (default) and English UI (D-005)
- OpenStreetMap for addresses, maps and route distances (D-007)
- Azure VM with Docker Compose and Caddy (D-003); CI and deploy on GitHub Actions (D-006)

## Architecture
```mermaid
flowchart LR
  B[Browser / phone] -- HTTPS --> W[web: Caddy<br/>TLS, headers, SPA files]
  W -- "/api, /sanctum" --> A[app: Laravel php-fpm]
  A --> D[(PostgreSQL 16)]
  Q[worker: queue] --> D
  S[scheduler] --> D
```
More in [docs/agents/ARCHITECTURE.md](docs/agents/ARCHITECTURE.md).

## Run locally
Needs Docker. PHP runs only in the `backend` container.

```bash
cp .env.example .env    # set DB_PASSWORD and TEST_PASSWORD_*
docker compose run --rm --no-deps backend composer install
docker compose run --rm --no-deps backend php artisan key:generate --show   # paste into APP_KEY in .env
docker compose up -d
docker compose exec backend php artisan migrate
docker compose exec backend php artisan db:seed
```
The app is at `http://localhost:${WEB_PORT}`, the API at `http://127.0.0.1:${API_PORT}/api/health`.
All local settings are in the root `.env`; [.env.example](.env.example) lists them.

## Tests and checks
```bash
docker compose exec backend php vendor/bin/phpunit    # backend tests (PostgreSQL, database app_test)
docker compose exec backend vendor/bin/pint --test    # backend lint
docker compose exec frontend npm test                 # frontend tests (Vitest)
docker compose exec frontend npm run lint
docker compose exec frontend npm run typecheck
python3 docs/agents/tools/ledger-lint.py              # decisions ledger
```
CI runs all of these, plus a production build checked with `scripts/smoke.sh` ([ci.yml](.github/workflows/ci.yml)).

## Deploy
A merge to `main` with green CI builds the images, pushes them to GHCR and deploys them to
the VM, then runs `scripts/smoke.sh` against the live URL (D-006). Setup and rollback:
[docs/DEPLOY.md](docs/DEPLOY.md).

## Status
Every requirement, with its status, code, test and live proof, is in
[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md). That file is also the task list; there is no separate `TODO.md`. The order of the work and its dates are in [docs/PLAN.md](docs/PLAN.md).

Done:
- Docker stack, CI, production build, automatic deploy to the live URL
- Health check, session login with four roles, bilingual login page in the approved design
- Sign-up with the email confirmed by a link before ordering, the catalog and product pages, the owner's menu with prices and photos
- The checkout: the estimate, the possible days, the address check, sending the order and its confirmation
- "Comenzile mele": a customer's own orders, each changed or cancelled until midnight before its production day
- The production board: what is made today and tomorrow with a checklist per product, and the owner's pickups of the day
- The courier's route of the day: the map, navigation, delivered with a photo, a problem
- The owner's calendar: the capacity of each day, busy, closed and no-delivery days, and how many days ahead customers order; the orders that no longer fit get a proposal for another day
- The owner's reports of a month: orders per product, load per production day, deliveries on time
- Emails to the customer when an order is confirmed, changed or cancelled, when it goes into production, is ready for pickup, leaves with the courier or could not be delivered, sent by the queue worker through Brevo (D-013, D-023; live once Brevo is set up, [docs/DEPLOY.md](docs/DEPLOY.md) step 10)
- Approved mocks: catalog, cake order, box order, checkout, sign-up, "Comenzile mele", production board, courier, owner calendar, reports ([docs/design](docs/design))

Not done yet:
- The 8 March simulation
- The shop's product list with prices (Q-017) and a real week of orders for `ORDERS.md` (Q-018)

## Repo map
- `backend/`, `frontend/`: the API and the SPA
- `docs/agents/`: decisions, patterns, contracts, open questions, architecture
- `docs/design/`: design rules, mocks, screenshots
- [INTERVIEW.md](INTERVIEW.md), [AI_LOG.md](AI_LOG.md)

Delivery zone boundaries: © OpenStreetMap contributors, ODbL 1.0 ([source and licence](backend/database/data/README.md)).
