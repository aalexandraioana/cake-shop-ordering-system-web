# Decisions — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
- D-001 · Laravel REST API backend, React SPA frontend
- D-002 · PostgreSQL without PostGIS; zone check in PHP
- D-003 · Host on an Azure VM with Docker Compose and Caddy
- D-004 · Sanctum session cookies for login; bcrypt passwords
- D-005 · Bilingual UI: Romanian (default) and English
- D-006 · Deploy pipeline: green CI on main → GHCR → restricted SSH deploy → live smoke test
- D-007 · OpenStreetMap for addresses, maps and route distances

---

## D-001 · Laravel REST API backend, React SPA frontend
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** The backend is a Laravel (PHP) REST API. The frontend is a React single-page app that talks to the backend only through that API.
- **Why:** The user's choice after comparing alternatives. A separate SPA makes the REST API the contract the course requires (documented routes, C- entry). Laravel brings transactions with row locks, queues and a scheduler for the twist. The user can restate this in their own words.
- **Rejected:** Laravel + Inertia (no REST API between UI and server), Laravel + Livewire (weak fit for the courier app and zone map), NestJS / Express + React, Next.js full-stack (background jobs need a separate worker), Django, ASP.NET Core.
- **Evidence:** user decision 2026-12-05; no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-002 · PostgreSQL without PostGIS; zone check in PHP
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** All app data lives in PostgreSQL. No PostGIS: delivery zones are stored as coordinate lists, and the point-in-polygon check is our own PHP function with unit tests.
- **Why:** Keep dependencies minimal (the user's reason). A few zones in one city need no spatial database, and an own, tested function is easy to explain.
- **Rejected:** PostGIS (one more dependency for a single check); MySQL / MariaDB (course examples and CI assume PostgreSQL).
- **Evidence:** user decision 2026-12-05; no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-05

## D-003 · Host on an Azure VM with Docker Compose and Caddy
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** Production runs on one Azure Linux VM: Docker Compose runs the Laravel app, queue worker, scheduler, PostgreSQL and Caddy (automatic HTTPS). Secrets live only in a .env on the server.
- **Why:** The user's choice. It follows the Lab 2 VPS recipe, never sleeps, keeps a persistent disk, and runs the worker and scheduler the twist needs in one place.
- **Rejected:** Azure App Service + managed PostgreSQL (worker and scheduler need extra pieces, costs are easier to miss); Render, Railway, Fly.io.
- **Evidence:** user decision 2026-12-05; no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-06

## D-004 · Sanctum session cookies for login; bcrypt passwords
- **Status:** approved
- **Date:** 2026-12-05
- **Rule:** The SPA logs in with Laravel Sanctum's SPA mode: a session cookie (HttpOnly, SameSite=Lax, Secure in production) plus a CSRF token, on one domain. Only requests from the SPA's origins (SANCTUM_STATEFUL_DOMAINS) can log in; others get 403. Passwords are hashed with bcrypt (Laravel default).
- **Why:** The user's choice. Nothing sensitive is readable by JavaScript (an XSS bug cannot steal a token), SameSite=Lax blocks most CSRF before the token check, and one domain needs no CORS rules.
- **Rejected:** Sanctum API tokens and JWT (a token in browser storage can be stolen through XSS; JWT also adds a dependency and makes logout harder); separate frontend and API domains (CORS and cross-site cookies).
- **Evidence:** backend/bootstrap/app.php:18, backend/app/Http/Controllers/AuthController.php:19, backend/tests/Feature/AuthTest.php
- **Source:** user · confidence high
- **Confirmed:** 2026-12-06

## D-005 · Bilingual UI: Romanian (default) and English
- **Status:** approved
- **Date:** 2026-12-06
- **Rule:** Every screen offers a RO | EN toggle; Romanian is the default on a first visit. All UI text lives in two dictionaries with identical, type-checked keys (no i18n library). The choice is saved in localStorage and sets <html lang>. Server error texts are never shown; the client maps each error case to its own translated message.
- **Why:** The user's requirement: the shop's customers are Romanian, English is one click away. Two languages and a few strings need no library; type-checked keys make a missing translation a build error.
- **Rejected:** react-i18next (two dependencies for ~15 strings); showing the backend's English error texts.
- **Evidence:** frontend/src/i18n/en.ts:4 (keys typed from ro.ts), frontend/src/i18n/index.tsx, frontend/src/i18n/i18n.test.tsx
- **Source:** user · confidence high

## D-006 · Deploy pipeline: green CI on main → GHCR → restricted SSH deploy → live smoke test
- **Status:** approved
- **Date:** 2026-12-06
- **Rule:** After CI is green on a push to main, GitHub Actions builds both production images, pushes them to GHCR (public, tagged with the commit SHA and latest) and deploys over SSH with a deploy key that can only run deploy/deploy.sh with a commit SHA. Migrations and the test-account seed run at deploy. scripts/smoke.sh must pass against the live URL. Merging to main is the go-ahead for a deploy. Rollback: deploy an earlier SHA. Deploy secrets live only in the GitHub environment "production" and in the server's .env.
- **Why:** Lab 2 requires an automatic deploy on every merge to main, with proof that the live app works. The user chose public images (the VM pulls without credentials), a B1s VM and a cloudapp.azure.com name. Building in CI keeps every deploy identical; the restricted key limits what a leaked key can do.
- **Rejected:** building on the VM (slow on 1 GB RAM); the VM polling for new versions (more moving parts, no smoke result in GitHub); SSH open only to GitHub's IP ranges (hundreds of changing ranges); repository-level secrets (every job could read them).
- **Evidence:** .github/workflows/deploy.yml, deploy/deploy.sh:8, scripts/test-deploy-sh.sh, docs/DEPLOY.md
- **Source:** user · confidence high

## D-007 · OpenStreetMap for addresses, maps and route distances
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Addresses are geocoded with OpenStreetMap's Nominatim, at most one request per second, and every result is cached so an address is never looked up twice. Route distances are estimated from the straight-line distance between points; no outside routing service. Maps (zone drawing, the courier's route) use OpenStreetMap tiles; the courier's "Navigate" opens the phone's map app.
- **Why:** The user's choice: free, no account, no API key to keep secret, nothing billed. The brief allows estimated distances and asks for a geocoding cache; estimated distances keep the route heuristic testable offline.
- **Rejected:** Google Maps Platform (billing account and a secret API key, though it finds Romanian addresses more reliably).
- **Evidence:** user decision 2026-12-07; no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

