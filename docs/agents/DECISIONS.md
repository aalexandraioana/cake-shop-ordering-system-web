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

