# Open questions — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which real shop is the client, and who is the contact for the interview?
- Q-002 · Which stack: backend framework, frontend, language? · _answered_
- Q-003 · Which relational database (PostgreSQL, MySQL or MariaDB)? · _answered_
- Q-004 · Which host serves the live HTTPS URL (AWS, Render, Railway, Fly.io, VPS…)? · _answered_
- Q-005 · How many capacity units does each product consume, and what is the daily capacity per category?
- Q-006 · Which products are perishable, and what is their maximum transport time?
- Q-007 · Which delivery zones (polygons), fees, delivery windows and per-window delivery limits does the shop use? Is pickup offered?
- Q-008 · Which holidays block or raise capacity, and by how much?
- Q-009 · Which geocoding and map service, and which distance source for the route (real or estimated)?
- Q-010 · Which channel sends notifications (email, SMS, WhatsApp, in-app)?
- Q-011 · Sessions or JWT for authentication, and which password hash (bcrypt or argon2)? · _answered_
- Q-012 · How do we take screenshots of the app?
- Q-013 · What visual identity does the app use (the shop's brand colors and fonts, or our own)? · _answered_
- Q-014 · Does any person at the shop need more than one role (for example owner and confectioner)? · _investigating_

---

## Q-001 · Which real shop is the client, and who is the contact for the interview?
- **Status:** open
- **Blocks:** the catalog, options, capacity units, zones, holidays, seed data (INTERVIEW.md, ORDERS.md)
- **Who answers:** user

## Q-002 · Which stack: backend framework, frontend, language?
- **Status:** answered 2026-12-05
- **Blocks:** every command in AGENTS.md section 2, the layout, CI, tests
- **Who answers:** user
- **Answer:** Laravel REST API backend, React SPA frontend.
- **Recorded as:** D-001

## Q-003 · Which relational database (PostgreSQL, MySQL or MariaDB)?
- **Status:** answered 2026-12-05
- **Blocks:** schema, migrations, transactional capacity check, docker compose
- **Who answers:** user
- **Answer:** PostgreSQL without PostGIS.
- **Recorded as:** D-002

## Q-004 · Which host serves the live HTTPS URL (AWS, Render, Railway, Fly.io, VPS…)?
- **Status:** answered 2026-12-05
- **Blocks:** deploy, AGENTS.md section 5, the live-URL gate
- **Who answers:** user
- **Answer:** An Azure VM with Docker Compose and Caddy.
- **Recorded as:** D-003

## Q-005 · How many capacity units does each product consume, and what is the daily capacity per category?
- **Status:** open
- **Blocks:** the capacity rule (twist), its tests
- **Who answers:** the shop owner (interview)

## Q-006 · Which products are perishable, and what is their maximum transport time?
- **Status:** open
- **Blocks:** route ordering, its tests
- **Who answers:** the shop owner (interview)

## Q-007 · Which delivery zones (polygons), fees, delivery windows and per-window delivery limits does the shop use? Is pickup offered?
- **Status:** open
- **Blocks:** zone validation, feasible windows, route
- **Who answers:** the shop owner (interview)

## Q-008 · Which holidays block or raise capacity, and by how much?
- **Status:** open
- **Blocks:** holiday capacity, the 8 March simulation
- **Who answers:** the shop owner (interview)

## Q-009 · Which geocoding and map service, and which distance source for the route (real or estimated)?
- **Status:** open
- **Blocks:** address validation, route ordering, External contracts
- **Who answers:** user

## Q-010 · Which channel sends notifications (email, SMS, WhatsApp, in-app)?
- **Status:** open
- **Blocks:** confirmation, in-production and courier-on-the-way notices
- **Who answers:** user

## Q-011 · Sessions or JWT for authentication, and which password hash (bcrypt or argon2)?
- **Status:** answered 2026-12-05
- **Blocks:** auth, protected routes, roles
- **Who answers:** user
- **Answer:** Sanctum SPA session cookies; bcrypt.
- **Recorded as:** D-004

## Q-012 · How do we take screenshots of the app?
- **Status:** open
- **Blocks:** UI definition of done, docs/design/screens/
- **Who answers:** user (after Q-002)

## Q-013 · What visual identity does the app use (the shop's brand colors and fonts, or our own)?
- **Status:** answered 2026-12-06
- **Blocks:** design tokens in docs/design/DESIGN.md, every screen
- **Who answers:** user / the shop owner
- **Answer:** the user, from the shop: "we can use their product photos and they have a logo. they would like the feeling of the website to be premium, elegant, luxurious, with colors such as vernil, salve, gold, beige" (salve read as salvie, sage).
- **Recorded as:** proposed tokens in docs/design/mocks/tokens.css, pending approval into DESIGN.md

## Q-014 · Does any person at the shop need more than one role (for example owner and confectioner)?
- **Status:** investigating
- **Blocks:** whether users.role stays one column or becomes a roles table
- **Who answers:** the shop owner (interview, 2026-12-06)
- **Proposed answer:** one role per user, as built in plan 3; the user confirmed it for now.

