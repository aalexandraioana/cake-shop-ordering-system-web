# Open questions · Project and stack

> Entries for OPEN-QUESTIONS.md (the index there lists them all). Same rules as that file.

## Q-001 · Which real shop is the client, and who is the contact for the interview?
- **Status:** answered 2026-12-09
- **Blocks:** the catalog, options, capacity units, zones, holidays, seed data (INTERVIEW.md, ORDERS.md)
- **Who answers:** user
- **Answer (the user, INTERVIEW.md):** "Interviu · proprietar - cofetaria Doi Frati"; interviewed 2026-12-06, face to face, 45 min; "Proprietarul este de acord cu notițele și cu folosirea răspunsurilor în proiect".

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

## Q-009 · Which geocoding and map service, and which distance source for the route (real or estimated)?
- **Status:** answered 2026-12-07
- **Blocks:** address validation, route ordering, External contracts
- **Who answers:** user
- **Follow-up (2026-12-07, the user):** "i don't know about the map"; after the recommendation: "okay, then OpenStreetMap it is".
- **Answer:** OpenStreetMap: Nominatim geocoding with a cache, estimated straight-line distances, OSM map tiles.
- **Recorded as:** D-007

## Q-010 · Which channel sends notifications (email, SMS, WhatsApp, in-app)?
- **Status:** answered 2026-12-07
- **Blocks:** confirmation, in-production and courier-on-the-way notices
- **Who answers:** user
- **Answer:** the user: "via e-mail".
- **Recorded as:** D-013

## Q-011 · Sessions or JWT for authentication, and which password hash (bcrypt or argon2)?
- **Status:** answered 2026-12-05
- **Blocks:** auth, protected routes, roles
- **Who answers:** user
- **Answer:** Sanctum SPA session cookies; bcrypt.
- **Recorded as:** D-004

## Q-012 · How do we take screenshots of the app?
- **Status:** answered 2026-12-07
- **Blocks:** UI definition of done, docs/design/screens/
- **Who answers:** user (after Q-002)
- **Answer:** `scripts/screenshots.sh`: Playwright in a container sharing the frontend container's network, logging in with the owner test account from `.env` (the password stays in the environment). Light and dark, 390 and 1440 px; fails on horizontal scroll or content hidden under reduced motion. Approved with the restyle plan.
- **Recorded as:** AGENTS.md section 2

## Q-013 · What visual identity does the app use (the shop's brand colors and fonts, or our own)?
- **Status:** answered 2026-12-06
- **Blocks:** design tokens in docs/design/DESIGN.md, every screen
- **Who answers:** user / the shop owner
- **Answer:** the user, from the shop: "we can use their product photos and they have a logo. they would like the feeling of the website to be premium, elegant, luxurious, with colors such as vernil, salve, gold, beige" (salve read as salvie, sage).
- **Recorded as:** docs/design/DESIGN.md → Tokens (approved 2026-12-07)

## Q-014 · Does any person at the shop need more than one role (for example owner and confectioner)?
- **Status:** answered 2026-12-07
- **Blocks:** whether users.role stays one column or becomes a roles table
- **Who answers:** the shop owner (interview, 2026-12-06)
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "yes, the owner who also bakes".
- **Answer:** yes: the owner also works as a confectioner. The one-role column built in plan 3 must change or the owner role must include the confectioner's screens.
- **Recorded as:** D-014

## Q-029 · How is an order email kept from reaching an address that is not the customer's?
- **Status:** answered 2026-12-22
- **Blocks:** turning the emails on at the live site (Brevo, `docs/DEPLOY.md` step 10); the sign-up flow (D-021)
- **Who answers:** the user
- **Context:** sign-up accepts any free address and never checks it (D-021). The security review of PR #43 (plan 10): someone can sign up with a stranger's address, then place and cancel orders, so the shop's verified sender emails that stranger text the attacker typed (name, cake message), about 10 a minute within the order limits, and Brevo's 300 a day run out. Offered: (a) a daily cap on order emails per customer, or (b) verifying the address at sign-up, with no order email before it is verified.
- **Answer (the user, 2026-12-22):** "i would go with b honestly": verify the email address.
- **Recorded as:** D-021 (confirmed 2026-12-22), C-002, C-007; built in plan 10b (`EmailVerificationController`, `EnsureEmailConfirmed`, `ConfirmEmail.tsx`). The price-and-days preview stays open to an unconfirmed customer (the user, 2026-12-22).
