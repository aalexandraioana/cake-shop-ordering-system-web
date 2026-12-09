# Architecture — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
A Laravel REST API (D-001) over PostgreSQL (D-002) serves a React SPA, bilingual
RO/EN (D-005), for four roles: customer, confectioner, courier (mobile-first) and owner.
Production runs on an Azure VM with Docker Compose and Caddy (D-003; the stack is
built and checked in CI and deployed to the VM by D-006). Live at https://cake-shop-ordering.swedencentral.cloudapp.azure.com. Today: local dev stack, the health endpoint, session login and roles, the login page in the approved design (DS-cake-login), a home placeholder. Catalog, ordering, capacity and the courier route are not built yet.

```text
browser ──▶ frontend (Vite dev server :5173) ──/api, /sanctum──▶ backend (Laravel, artisan serve :8000) ──SQL──▶ db (PostgreSQL 16)
           serves the React SPA; proxies API calls, so the browser sees one origin (D-004)
                  routes/api.php: GET /api/health (C-001), login/me/logout (C-002)
```

Production (`docker-compose.prod.yml`):

```text
browser ──HTTPS──▶ web (Caddy: TLS, security headers)
                    ├─ /api/*, /sanctum/*, /up ──FastCGI──▶ app (php-fpm, Laravel) ──SQL──▶ db (PostgreSQL 16, volume pgdata)
                    └─ everything else ──▶ the built SPA (/srv/spa, index.html fallback)
                   worker (queue:work) and scheduler (schedule:work): same image as app, same db
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| frontend | `frontend/` | React SPA: `api.ts` (C-002 client), `pages/`, `i18n/` (D-005), `styles/` (design tokens shared with the mocks, PATTERN-001); fonts from @fontsource (D-015); theme follows the device (D-016) | backend, through the dev proxy |
| backend | `backend/` | REST API under `/api` | db |
| web (prod) | `deploy/Dockerfile.web`, `deploy/Caddyfile` | HTTPS, headers, SPA files, FastCGI to app | app |
| app, worker, scheduler (prod) | `backend/Dockerfile` target `prod` | php-fpm; queue worker; scheduler | db |
| db | `docker-compose.yml` service `db` | all app data; `app_test` for tests | — |

## Data flow
1. Health: `GET /api/health` → `HealthController` runs `select 1` → 200 ok, or 503 when the query fails (C-001).
2. Login (D-004, C-002): SPA (`App` checks `GET /api/me` on load; `Login` calls `api.login`) → `GET /sanctum/csrf-cookie` (XSRF-TOKEN cookie) → `POST /api/login` with `X-XSRF-TOKEN` → Sanctum marks the request stateful (Origin in SANCTUM_STATEFUL_DOMAINS) → `AuthController@login`: rate limit `login`, `Auth::attempt`, new session id → session row in `sessions`, cookie to the browser.
3. Authorised request: session cookie → `auth:sanctum` → optional `role:<roles>` (`EnsureRole`, 403 otherwise) → controller.

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| app data | PostgreSQL database `app`, volume `pgdata` | backend migrations | persists across restarts |
| test data | PostgreSQL database `app_test` | PHPUnit | created by `docker/postgres/init.sql` on a new volume |
| users and roles | table `users`, column `role` (CHECK: 4 values) | backend | one role per user (Q-014) |
| sessions | table `sessions` | Laravel session (database driver) | |

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| APP_KEY | root `.env` | backend | generated with `artisan key:generate --show` |
| DB_DATABASE, DB_USERNAME, DB_PASSWORD | root `.env` | db, backend | |
| DB_PORT, API_PORT | root `.env` | host port bindings (127.0.0.1 only) | |
| SANCTUM_STATEFUL_DOMAINS | compose default, root `.env` | backend | origins that get session login |
| WEB_PORT | root `.env` | frontend host port | the app at http://localhost:${WEB_PORT} |
| APP_DOMAIN, APP_URL, SESSION_SECURE_COOKIE, … | server `.env` (`.env.production.example`) | production stack | names only in the repo |
| IMAGE_TAG, HTTP_PORT, HTTPS_PORT, ENV_FILE | server `.env` | `docker-compose.prod.yml` | defaults: latest, 80, 443, .env; deploy.sh sets IMAGE_TAG |
| APP_DOMAIN, VM_USER, VM_KNOWN_HOSTS | GitHub environment `production` (variables) | deploy workflow | |
| VM_SSH_KEY, TEST_PASSWORD_* | GitHub environment `production` (secrets) | deploy workflow | |
| API_PROXY_TARGET | compose (`frontend`) | Vite dev proxy | default `http://backend:8000` |
| TEST_PASSWORD_OWNER, _CONFECTIONER, _COURIER, _CUSTOMER | root `.env` | TestAccountsSeeder (via `config/test_accounts.php`) | |
<!-- names only, never values -->

## Build, deploy, runtime
Local: `docker compose up -d` (AGENTS.md section 2).

Production images: `backend/Dockerfile` target `prod` (php:8.5-fpm, no dev packages, `www-data`, config and
routes cached at start, `expose_php` off) and `deploy/Dockerfile.web` (Node builds the SPA; `caddy:2` serves it).
Migrations and the test-account seed run at deploy (`artisan migrate --force`, `db:seed --force`), never in
the entrypoint.

Deploy (D-006, `docs/DEPLOY.md`): `ci` green on a push to `main` → `.github/workflows/deploy.yml` builds both
images, pushes them to `ghcr.io/aalexandraioana/cake-shop-ordering-system-web/{backend,web}` (tags: SHA,
`latest`) → SSH to the VM with a key whose forced command is `/opt/cake/deploy.sh` → it fetches that commit's
`docker-compose.prod.yml`, pulls the SHA images, `up -d`, `migrate --force`, `db:seed --force` → `smoke.sh`
against `https://<APP_DOMAIN>`. Secrets: GitHub environment `production` and `/opt/cake/.env` only.

CI (`.github/workflows/ci.yml`, GitHub-hosted `ubuntu-latest`, on every push and pull request):
- `backend`: PHP 8.5 + `pdo_pgsql`, `composer install`, `pint --test`, `composer audit`, PHPUnit against a `postgres:16` service (`app_test`). No secrets: `APP_KEY` and the DB password are throwaway per run.
- `frontend`: Node 26, `npm ci`, oxlint, `tsc -b`, Vitest, `vite build`, `npm audit --audit-level=high`.
- `prod-check` (after backend and frontend): builds both production images, starts `docker-compose.prod.yml` with `APP_DOMAIN=localhost`, migrates, seeds, runs `scripts/smoke.sh https://localhost --insecure`, checks worker and scheduler stay up. Throwaway secrets, masked.
- `ledger`: `python3 docs/agents/tools/ledger-lint.py`.

## Boundaries
HTTPS and security headers at Caddy (`deploy/Caddyfile`: HSTS, CSP, nosniff, Referrer-Policy; no Server/X-Powered-By). Production runs with `APP_DEBUG=false` and Secure cookies. Login and roles: D-004 (session cookies, CSRF, one domain), `role:<roles>` middleware, the users.role CHECK constraint. Price, feasible dates and capacity are computed on the server (AGENTS.md section 4). Contracts go in CONTRACTS.md.
