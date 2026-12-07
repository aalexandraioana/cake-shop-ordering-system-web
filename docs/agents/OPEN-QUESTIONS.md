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
- Q-015 · What is the price per kilogram of each cake, and is the price at ordering final or an estimate settled at the real weight?
- Q-016 · Who delivers today, and who would use the courier and confectioner screens?
- Q-017 · Which products go on the site, and can we get the menu with photos and prices?
- Q-018 · Can the shop give a real week of orders from its notebook, anonymized, for ORDERS.md?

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
- **From the interview (2026-12-07, interview-notes.md):** no unit or daily numbers yet. Q9: "pentru o comanda obisnuita, in jur de 8 ore, pregatim in general produsele cu o zi inainte de data livrarii". Q12: "ce depasete capacitatea de productie, refuzam".
- **Still needed:** the units per product (or per kg of cake) and the daily capacity per category.

## Q-006 · Which products are perishable, and what is their maximum transport time?
- **Status:** open
- **Blocks:** route ordering, its tests
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-07, interview-notes.md):** Q10: "termenul de valabilitate este de 72h". That is shelf life, not time in the car.
- **Still needed:** which products spoil in transport (cream, mousse?) and the maximum minutes in the car.

## Q-007 · Which delivery zones (polygons), fees, delivery windows and per-window delivery limits does the shop use? Is pickup offered?
- **Status:** open
- **Blocks:** zone validation, feasible windows, route
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-07, interview-notes.md):** Q15: "zona Sibiu, Selimbar, eventual Cisnadie, mai departe nu". Q16: "intre 12-15 pentru comenzi standard facute cu 2-3 zile inainte". Q1: pickup is offered ("posibilitatea de preluare din cofetarie sau livrare la domiciliu").
- **Still needed:** the fee per zone; whether Cisnadie is in or out; the limit of deliveries in the 12–15 window; pickup hours; whether any window other than 12–15 exists (one window makes the route's window rule trivial).

## Q-008 · Which holidays block or raise capacity, and by how much?
- **Status:** open
- **Blocks:** holiday capacity, the 8 March simulation
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-07, interview-notes.md):** Q12: busiest are "Craciun, Valentine's Day, 1 martie, 8 martie, perioadele de nunti, botezuri si petrecerile de sfarsit de an ale firmelor"; "s-ar putea sa fie nevoie de o marja mai mare de standardul de 2-3 zile". Q13: "poate ore in plus, dar in principal incercam sa ne pregatim din timp"; no reduced menu. Q14 (blocked): "zilele de concediu, plus anumite sarbatori legale".
- **Still needed:** which legal holidays are blocked; by how much capacity rises on each busy day; the longer lead time before holidays, in days.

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

## Q-015 · What is the price per kilogram of each cake, and is the price at ordering final or an estimate settled at the real weight?
- **Status:** open
- **Blocks:** server-side price calculation, the catalog's "de la — lei", the price-tampering test
- **Who answers:** the shop owner
- **From the interview (2026-12-07, interview-notes.md):** Q6: "dimensiunea minima fiind de 1.5kg, insa este destul de greu de fixat un pret pe dimensiune [...] clientul poate cere un tort de 2kg, dar in final sa iasa un tort de 2.1 sau 2.2kg". Q7: "pret per kilogram"; "personalizarea costa 35 de lei".
- **Still needed:** the lei per kg per cake; the price of the other products (pastries, tarts, eclairs: per piece?); the weight steps a customer can pick; whether 35 lei covers the message, the figurines, or each one.

## Q-016 · Who delivers today, and who would use the courier and confectioner screens?
- **Status:** open
- **Blocks:** the courier app, the roles, the route
- **Who answers:** the shop owner
- **From the interview (2026-12-07, interview-notes.md):** Q17: "clientul ar trebui sa o vada si un administrator care sa poata gestiona si meniul care se schimba ocazional". The brief requires the confectioner and courier roles too.

## Q-017 · Which products go on the site, and can we get the menu with photos and prices?
- **Status:** open
- **Blocks:** the catalog, seed data, the catalog mock's content
- **Who answers:** the shop owner
- **From the interview (2026-12-07, interview-notes.md):** Q5: "prajituri, tarte, eclere, dar si torturi si candy bar-uri"; "as adauga doar comenzi de produse rulate zilnic, nu comenzi pentru evenimente mari". Q6 (cake options): size from 1.5 kg, "mesaj personalizat", "figurine pentru copii".
- **Still needed:** the product list; whether candy bars are on the site; options for the other categories (flavour?).

## Q-018 · Can the shop give a real week of orders from its notebook, anonymized, for ORDERS.md?
- **Status:** open
- **Blocks:** ORDERS.md, the live data the Definition of Done asks for, the route test on real addresses
- **Who answers:** the shop owner
- **From the interview (2026-12-07, interview-notes.md):** Q2: orders are written "in caiet".

