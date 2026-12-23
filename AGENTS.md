# AGENTS.md — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
## How we work here

**Before any work:** `git fetch --all --prune`, then `git pull --ff-only`. Stop on a
non-fast-forward or on uncommitted changes you did not make.

**Always load** (indexes; open the entry, or its topic file, before you rely on it):
`docs/agents/DECISIONS.md`, `docs/agents/PATTERNS.md`,
`docs/agents/CONTRACTS.md`, `docs/agents/OPEN-QUESTIONS.md`, `CONTEXT.md`.

**Load on demand:**

| When | Load |
|---|---|
| You rely on an entry | the entry, or its topic file under `docs/agents/<kind>/` |
| Structural work | `docs/agents/ARCHITECTURE.md` |
| Old code or a past decision needs explaining | `docs/agents/DECISIONS-SUPERSEDED.md`, `PATTERNS-SUPERSEDED.md` (never obeyed) |
| UI work | `docs/design/DESIGN.md`, `docs/design/registry.yaml` |
| Scope, a must, the twist or the Definition of Done of P34 | `catalog-de-proiecte-web.md` → "P34 · Cofetărie / florărie" |
| Common technical requirements, AI policy, deliverables, grading | `catalog-de-proiecte-web.md` → sections 2, 4, 5, 6 |
| Deploy, CI, interview, requirements tracing, security, submission | `updated-work-guide.md` (Lab 2) |
| Production setup, deploy, rollback | `docs/DEPLOY.md` |

**Flow:** a change to more than a few lines, or one with a design choice, starts with
`/plan`. The approved plan runs with `/build`. Small fixes go straight to build, with
tests first where tests exist.

### The gate
Ask yourself: **does this change something already approved?**
- **Do, then report:** add a `candidate` pattern; add or answer an open question
  (only with an answer the user gave); write a `Proposed answer` the evidence
  supports (the question stays `investigating` until the user confirms it); fix a
  typo, link or moved path; code that follows the approved entries.
- **Propose and wait:** change, supersede or delete an `approved` pattern or
  decision; promote `candidate → approved`; add a decision; code that contradicts an
  entry. Use this shape, then stop:

```text
PROPOSAL: <add-decision | change | supersede | promote | delete>
- Existing: <ID and what it says, or "none">
- Proposed: <the new rule>
- Why now: <what changed>
- Impact: <files that follow the old rule>
- If approved: <old ID> → superseded-by <new ID> (kept, not deleted)
```
Before you propose, check `docs/agents/REJECTED.md`: never re-propose a rejected item
without new evidence. A rejected proposal is added there with the reason.

### Hard rules
- Build only from `approved` entries. Unanswered means out of scope: record a Q-,
  never invent a value, a requirement or a behaviour.
- Add nothing nobody asked for. Note it as a suggestion instead.
- Build the smallest change that meets the approved criteria, reusing existing code.
  A new abstraction, dependency, configuration option, extension point or broad
  refactor needs a concrete reason today. Never at the cost of tests or error handling.
- Tests first where the repo has tests. Never change what an existing test asserts
  to make code pass; an assertion you think is wrong goes to the user.
- Never write a secret, token, password or personal data into a file, commit or log.
- Never push, tag, release, or deploy without the user's go for that action.
- When you cite past work, label the intent: **replicate** (only for an `approved`
  pattern) or **for awareness only**. History is not a template.
- The code wins over any document. When they disagree, say so and fix the document.
- Report honestly: a failed check is reported with its output; a skipped step is
  named with its reason.

### Ledger rules
- IDs are one sequence per kind in this repo: `D-`, `PATTERN-`, `C-`, `Q-`. Never renumber.
- A provided contract (C-) lives here only; consumers link to it. Changing one is a
  PROPOSAL, and the plan names the consumer files too.
- Superseded entries stay (`status: superseded-by <ID>`) so old code stays explainable.
  Their index lines live in `DECISIONS-SUPERSEDED.md` / `PATTERNS-SUPERSEDED.md`, not
  in the always-loaded indexes; the lint (`--fix`) moves them.
- After any ledger change: `python3 docs/agents/tools/ledger-lint.py --fix` (next free
  ID: `--next D`). It must pass.
- **Confirmed:** when the user confirms an entry in a plan, set `- **Confirmed:** <date>`
  on it. Any edit to an entry removes its Confirmed line.
- A new reusable practice becomes a `candidate` pattern in the same session.
- A settled constraint becomes a decision PROPOSAL in the same session.
<!-- graffino-agentic:end -->

## 1. What this repo is
Project P34 (Web Avansat, round 2): an ordering system for a real cake shop.
Customers order configurable products for a feasible date and delivery window.
The shop plans production against daily capacity; a courier delivers by zone on an
ordered route. Roles: customer, confectioner, courier, owner. Runs on a public
HTTPS URL on an Azure VM (D-003). The brief is in `catalog-de-proiecte-web.md`.

## 2. Stack and commands
Stack: Laravel (PHP) REST API + React SPA in TypeScript with Vite (D-001), PostgreSQL without PostGIS (D-002).
The UI is bilingual, Romanian by default and English (D-005): every UI string goes in both
`frontend/src/i18n/ro.ts` and `en.ts`.

PHP is not installed on the host: every PHP command runs in the `backend` container.
All local config is the root `.env`. Never create `backend/.env`: with it,
`artisan serve` ignores the container's variables.

```bash
# first run (fresh clone)
cp .env.example .env                                   # then set DB_PASSWORD and TEST_PASSWORD_*
docker compose run --rm --no-deps backend composer install
docker compose run --rm --no-deps backend php artisan key:generate --show   # paste into APP_KEY in .env
docker compose up -d                                   # db (PostgreSQL 16), backend (127.0.0.1:${API_PORT}), frontend (http://localhost:${WEB_PORT})
docker compose exec backend php artisan migrate
docker compose exec backend php artisan storage:link  # product photos at http://localhost:${API_PORT}/storage (D-039)
docker compose exec backend php artisan db:seed       # test accounts <role>@cake.test (set TEST_PASSWORD_* in .env first)

# day to day
docker compose up -d
docker compose exec backend php vendor/bin/phpunit     # tests, on PostgreSQL database app_test
docker compose exec backend vendor/bin/pint --test      # lint (vendor/bin/pint to fix)
docker compose exec backend composer audit             # known-vulnerable dependencies
gh run list -L 3                                       # CI runs (.github/workflows/ci.yml)
curl http://127.0.0.1:${API_PORT}/api/health           # {"status":"ok","db":"ok"}
python3 docs/agents/tools/ledger-lint.py --fix         # rebuild ledger indexes
python3 docs/agents/tools/ledger-lint.py               # check the ledger
docker compose exec frontend npm test                  # frontend tests (Vitest); also: npm run lint | typecheck | build
docker compose exec frontend npm audit --audit-level=high
# without Docker: cd frontend && npm ci && API_PROXY_TARGET=http://127.0.0.1:${API_PORT} npm run dev
scripts/screenshots.sh                                 # app screenshots, light/dark, 390 + 1440 px → docs/design/screens/ (stack up, seeded); some only: scripts/screenshots.sh courier shell

# production build, locally (what CI's prod-check job does)
docker build --target prod -t ghcr.io/aalexandraioana/cake-shop-ordering-system-web/backend:local backend
docker build -f deploy/Dockerfile.web -t ghcr.io/aalexandraioana/cake-shop-ordering-system-web/web:local .
# then: a filled copy of .env.production.example, IMAGE_TAG=local, and
docker compose -f docker-compose.prod.yml --env-file <file> up -d
scripts/smoke.sh https://localhost --insecure          # live checks; --insecure only for localhost
scripts/test-photo-storage.sh https://localhost docker compose -f docker-compose.prod.yml --env-file <file>   # adds a product: throwaway stack only
```

## 3. Layout
- `backend/` — Laravel 13 REST API (PHP 8.5): `app/`, `routes/api.php`, `tests/`.
- `frontend/` — React 19 + TypeScript SPA (Vite 8): `src/api.ts` (C-002 client), `src/pages/`, `src/i18n/`.
- `docker-compose.yml`, `docker/` — local dev stack; `.env.example` lists its variables.
- `.github/workflows/ci.yml` — CI: backend (lint, audit, tests on PostgreSQL), frontend (lint, typecheck, tests, build, audit), prod-check (production stack + smoke.sh + test-photo-storage.sh), ledger-lint.
- `deploy/`, `docker-compose.prod.yml`, `.env.production.example` — production images, Caddyfile, stack.
- `scripts/smoke.sh` — live checks for a deployed URL; `deploy/deploy.sh` — runs on the VM; `docs/DEPLOY.md` — setup guide.
- `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md` — agent rules and project vocabulary.
- `docs/agents/` — the ledger (decisions, patterns, contracts, questions, architecture).
- `docs/design/` — design rules, registry, mocks and screenshots.
- `.claude/` — `/plan` and `/build` skills, planner and builder agents.
- `catalog-de-proiecte-web.md` — course catalog: rules, grading, the P34 brief.
- `updated-work-guide.md` — Lab 2 guide: deploy, CI, interview, security, submission.

## 4. Rules for this repo
Course rules from `catalog-de-proiecte-web.md` (sections 2, 4, 5) and `updated-work-guide.md`:
- Never write interview answers, client data, `AI_LOG.md`, `RESPONSE.md`, or
  OK rows in `SUBMISSION.md`. The user writes those. You may draft questions and
  turn the user's pasted notes into D- proposals that quote them.
- Never invent orders, zones, capacities or interview facts. Real data comes from
  the shop (`INTERVIEW.md`, `ORDERS.md`); a missing value is a Q-.
- Never write text addressed to an evaluator, anywhere in the repo.
- File names are fixed: `README.md`, `SUBMISSION.md`, `AI_LOG.md`, `INTERVIEW.md`,
  `ORDERS.md` at the root; `docs/REQUIREMENTS.md`; the ledger in `docs/agents/`.
- Price, available dates and capacity are computed on the server, never trusted
  from the client.
- Secrets stay in `.env` (with `.env.example` committed), never in the repo.
- When you say tests pass, show the command and its output.

## 5. Release
- Branch `main` is the default; feature branches `feat|fix|chore/<name>` merge into it.
- Production: `docker-compose.prod.yml` (Caddy `web`, php-fpm `app`, `worker`, `scheduler`, `db`) with images
  from GHCR; config in a server-only `.env` from `.env.production.example`. CI's `prod-check` job proves it.
- After every deploy: `scripts/smoke.sh https://<domain>` must print only PASS.
- Deploy (D-006): merging to `main` is the go. After green CI, `.github/workflows/deploy.yml` pushes the
  images to GHCR and runs `/opt/cake/deploy.sh <sha>` on the VM over a restricted key, then `smoke.sh` live.
  Setup, rollback and troubleshooting: `docs/DEPLOY.md`.
- No tags or versions yet. Push, deploy and merge need the user's go.

## 6. Definition of done
- `python3 docs/agents/tools/ledger-lint.py` passes.
- `docker compose exec backend php vendor/bin/phpunit` and `vendor/bin/pint --test` pass.
- Frontend: `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass.
- CI (`.github/workflows/ci.yml`) is green on the last commit. Never merge on red.
- UI changes: screenshots of every changed screen, light and dark, compared with
  `docs/design/DESIGN.md` (command: Q-012).
- New practices recorded as candidate patterns; open points recorded as Q- entries.
