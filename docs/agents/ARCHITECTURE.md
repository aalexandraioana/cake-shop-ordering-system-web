# Architecture — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
A Laravel REST API (D-001) over PostgreSQL (D-002) serves a React SPA (not built
yet) for four roles: customer, confectioner, courier (mobile-first) and owner.
Production runs on an Azure VM with Docker Compose and Caddy (D-003, not set up
yet). Today: local dev stack, the health endpoint, session login and roles.

```text
browser ──HTTP──▶ backend (Laravel, php artisan serve :8000) ──SQL──▶ db (PostgreSQL 16)
                  routes/api.php: GET /api/health (C-001), login/me/logout (C-002)
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| backend | `backend/` | REST API under `/api` | db |
| db | `docker-compose.yml` service `db` | all app data; `app_test` for tests | — |

## Data flow
1. Health: `GET /api/health` → `HealthController` runs `select 1` → 200 ok, or 503 when the query fails (C-001).
2. Login (D-004, C-002): SPA → `GET /sanctum/csrf-cookie` (XSRF-TOKEN cookie) → `POST /api/login` with `X-XSRF-TOKEN` → Sanctum marks the request stateful (Origin in SANCTUM_STATEFUL_DOMAINS) → `AuthController@login`: rate limit `login`, `Auth::attempt`, new session id → session row in `sessions`, cookie to the browser.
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
| TEST_PASSWORD_OWNER, _CONFECTIONER, _COURIER, _CUSTOMER | root `.env` | TestAccountsSeeder (via `config/test_accounts.php`) | |
<!-- names only, never values -->

## Build, deploy, runtime
Local: `docker compose up -d` (AGENTS.md section 2). Production and deploy: not set up yet (D-003, plan 5).

CI (`.github/workflows/ci.yml`, GitHub-hosted `ubuntu-latest`, on every push and pull request):
- `backend`: PHP 8.5 + `pdo_pgsql`, `composer install`, `pint --test`, `composer audit`, PHPUnit against a `postgres:16` service (`app_test`). No secrets: `APP_KEY` and the DB password are throwaway per run.
- `ledger`: `python3 docs/agents/tools/ledger-lint.py`.

## Boundaries
Login and roles: D-004 (session cookies, CSRF, one domain), `role:<roles>` middleware, the users.role CHECK constraint. Price, feasible dates and capacity are computed on the server (AGENTS.md section 4). Contracts go in CONTRACTS.md.
