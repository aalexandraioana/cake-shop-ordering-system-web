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
- D-008 · Ordering notice set by the owner (2 days, 4 before busy days to start); changes until the day before
- D-009 · Capacity is counted against daily limits on the production day, the day before delivery
- D-010 · The site sells standard products only, with a notes field
- D-011 · Free delivery to Sibiu, Șelimbăr and Cisnădie in fixed windows; pickup in shop hours
- D-012 · Prices per 100 g, shown as an estimate, or per piece, exact; figurines or a special design 35 lei; message free
- D-013 · Customer notifications by email
- D-014 · The owner can do everything a confectioner can
- D-015 · Fonts are self-hosted from the @fontsource packages
- D-016 · The theme follows the device's light or dark setting
- D-017 · A failed delivery can be picked up the same day, or the order ends
- D-018 · Orders: several products, a customer account, no online payment
- D-019 · Zones are the localities' boundaries; one courier route a day; the catalog is home; three reports
- D-020 · Order statuses; confirmation is automatic
- D-021 · Contact: the phone number is given with each order; sign-up asks name, email, password
- D-022 · Frontend libraries: react-router and leaflet
- D-023 · Emails go through Brevo
- D-024 · When a day is over capacity, the orders placed last move
- D-025 · The owner marks pickups from "Comenzi ridicate astăzi"
- D-026 · Shop location, ordering horizon and route timings
- D-027 · 8 March is simulated with 40 generated orders against a capacity of 25
- D-028 · Photos are deleted 30 days after the order is fulfilled
- D-029 · The app runs on Romanian time
- D-030 · Product names and descriptions, and emails, are in Romanian only
- D-031 · Two Laravel advisories with miswritten version ranges are ignored in the audit
- D-032 · A box is priced per 100 g of its weight
- D-033 · Each delivery zone is the administrative unit, its largest part only; its boundary counts as inside
- D-034 · What counts against capacity, and how dates are counted
- D-035 · Fixed Romanian paths; guests browse the catalog
- D-036 · Password strength: 8 to 72 characters, lower and upper case, a digit and a symbol
- D-037 · A reference photo stays in the browser until the order is sent, then is shrunk and kept private
- D-038 · A product is hidden, never deleted; its category is fixed; a box needs a weight; a piece has a price per piece
- D-039 · Product photos are public files in a Docker volume, served by Caddy
- D-040 · Address lookup: only the street and town are sent; a known street in a zone is enough
- D-041 · How the checkout calendar shows why a day cannot be picked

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
- **Confirmed:** 2026-12-10

## D-006 · Deploy pipeline: green CI on main → GHCR → restricted SSH deploy → live smoke test
- **Status:** approved
- **Date:** 2026-12-06
- **Rule:** After CI is green on a push to main, GitHub Actions builds both production images, pushes them to GHCR (public, tagged with the commit SHA and latest) and deploys over SSH with a deploy key that can only run deploy/deploy.sh with a commit SHA. Migrations and the test-account seed run at deploy. scripts/smoke.sh must pass against the live URL. Merging to main is the go-ahead for a deploy. Rollback: deploy an earlier SHA. Deploy secrets live only in the GitHub environment "production" and in the server's .env.
- **Why:** Lab 2 requires an automatic deploy on every merge to main, with proof that the live app works. The user chose public images (the VM pulls without credentials), a B1s VM and a cloudapp.azure.com name. Building in CI keeps every deploy identical; the restricted key limits what a leaked key can do.
- **Rejected:** building on the VM (slow on 1 GB RAM); the VM polling for new versions (more moving parts, no smoke result in GitHub); SSH open only to GitHub's IP ranges (hundreds of changing ranges); repository-level secrets (every job could read them).
- **Evidence:** .github/workflows/deploy.yml, deploy/deploy.sh:8, scripts/test-deploy-sh.sh, docs/DEPLOY.md
- **Source:** user · confidence high
- **Confirmed:** 2026-12-13

## D-007 · OpenStreetMap for addresses, maps and route distances
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Addresses are geocoded with OpenStreetMap's Nominatim, at most one request per second, and every result is cached so an address is never looked up twice. Route distances are estimated from the straight-line distance between points, multiplied by 1.3 for roads that are not straight; no outside routing service. Maps (zone drawing, the courier's route) use OpenStreetMap tiles; the courier's "Navigate" opens the phone's map app.
- **Why:** The user's choice: free, no account, no API key to keep secret, nothing billed. The brief allows estimated distances and asks for a geocoding cache; estimated distances keep the route heuristic testable offline. The 1.3 road factor (the user, 2026-12-22, plan 15): the straight line alone makes routes look shorter than they are, and the route must keep every cake under 2 hours in the car (D-011).
- **Rejected:** Google Maps Platform (billing account and a secret API key, though it finds Romanian addresses more reliably).
- **Evidence:** user decision 2026-12-07; road factor: user decision 2026-12-22; addresses: backend/app/Services/AddressLookup.php (C-006); route distances: backend/app/Support/RoutePlanner.php (plan 15); the courier's map and "Navighează": frontend/src/components/RouteMap.tsx, frontend/src/pages/Courier.tsx (plan 16); zone drawing: no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-008 · Ordering notice set by the owner (2 days, 4 before busy days to start); changes until the day before
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** The owner sets two notice values: one for normal days (2 days to start) and one for all busy days (4 days to start). The owner marks busy days (Christmas, Easter, 14 February, 1 and 8 March…) closed days and no-delivery days for any date or range of dates, each year. On a no-delivery day pickup stays open and deliveries are not offered; deliveries already booked for it get reschedule proposals (Q-020). Notice is checked when an order is placed or changed. The customer can change or cancel an order until midnight before the production day (made precise 2026-12-21): an order for Thursday, made on Wednesday, through Tuesday. On a change the date rules (notice, horizon, closed and no-delivery days, window, capacity) are checked again when the products, the date or delivery or pickup change, not for the phone, the recipient or the address alone; a new address must still be in a zone (2026-12-21). The server enforces all of it.
- **Why:** INTERVIEW.md Q4: "De regula, cu 2-3 zile inainte"; Q25: "Poate puțin mai devreme, cu 3–4 zile înainte"; Q8: "Cu o zi inainte, cand incepe si onorarea unei comenzi standard". 2 is the low end of 2-3; 4 is the high end of 3-4, to protect capacity. The user (2026-12-10): "the closed days need to be configurable anyway, as well as the periods when you need to make a booking in advance"; one busy-day notice is enough; Easter follows the same rules (Q-008); keep the "Fără livrări" days of the owner calendar mock. The user (2026-12-21, plan 11) accepted the last moment and which changes check the dates again: near a busy day a phone number could otherwise not be corrected.
- **Rejected:** 3 days before busy days; fixed notice values; a different notice for each busy period.
- **Evidence:** Q-008, Q-005; INTERVIEW.md (2026-12-06), details relayed by the user on 2026-12-07 in OPEN-QUESTIONS.md; user decisions 2026-12-10 and 2026-12-21; backend/app/Services/Feasibility.php; backend/app/Services/CancelOrder.php; backend/app/Services/ChangeOrder.php
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-21

## D-009 · Capacity is counted against daily limits on the production day, the day before delivery
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Each order uses capacity on its production day: the day before delivery (Tuesday deliveries are made on Monday). Every cake from 1.5 to 4 kg counts as 1 whatever its weight; the default daily limits are 20 cakes, 50 boxes in total for prăjituri, tarts and eclairs together, 50 boxes of sărățele, and 300 single pieces in total. The owner blocks closed dates and can raise a day's capacity, up to double. The check runs in a transaction when the order is placed; a full day is refused with the next feasible days offered.
- **Why:** INTERVIEW.md Q9: "pregatim in general produsele cu o zi inainte de data livrarii"; Q18: "în jur de 20–30 de torturi", "poate cel puțin 50 de cutii din fiecare"; Q19: "Un tort de 3 kg nu e încă foarte mare, deci ocupă cam cât unul de 1,5 kg"; Q14: "Zilele de concediu, de obicei candva pe timpul verii, plus anumite sarbatori legale"; Q24: "poate capacitatea se poate dubla". 20 is the low end of 20-30. The user (2026-12-21), replacing 50 boxes of each: "shared cake limit max 20, platouri(boxes) - 50 boxes total, shared pool, saratele - 50 boxes and single pieces 300 pieces total, one shared pool" (Q-017).
- **Rejected:** 30 cakes a day; capacity by weight; 50 boxes for each category (the rule until 2026-12-21).
- **Evidence:** Q-005, Q-008; INTERVIEW.md (2026-12-06), details relayed by the user on 2026-12-07 in OPEN-QUESTIONS.md; backend/app/Services/Feasibility.php; backend/database/migrations/2026_12_21_100002_share_capacity_between_categories.php; backend/database/migrations/2026_12_22_100001_add_single_pieces.php; backend/tests/Feature/CapacityLimitTest.php; backend/tests/Feature/PiecesTest.php
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-27

## D-010 · The site sells standard products only, with a notes field
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** The catalog has cakes, prăjituri, tarts, eclairs and sărățele from the shop's standard menu, and single pieces, which take notes only. No candy bars, event cakes, deposits, or flavour or sponge choices. Every product takes free-text notes; a cake also takes a weight, a message, figurines and an optional reference photo. Next to the reference photo upload, the form says the cake may not look exactly like the photo, and that for a design closer to it the shop prefers to talk in person.
- **Why:** INTERVIEW.md Q31: "Doar produsele standard, cu rulaj zilnic; candy bar-urile și torturile pentru evenimente mari se comandă în persoană sau la telefon"; Q32: "Poate doar un câmp de observații ar fi util [...] rețetele sunt standard"; Q3: "Fara avans"; Q6: "Se poate adauga si un mesaj personalizat, eventual diverse figurine pentru copii"; Q34: "Da, însă nu putem promite că torturile vor arăta ca în poză, de aceea preferăm mai degrabă o discuție față în față".
- **Rejected:** Configurable sponge, cream and colours (the brief's example, not this shop).
- **Evidence:** Q-017 (sărățele and single pieces: the user, 2026-12-21); user decision 2026-12-09; INTERVIEW.md (2026-12-06), details relayed by the user on 2026-12-07 in OPEN-QUESTIONS.md; backend/app/Services/OrderPricing.php; backend/tests/Feature/PiecesTest.php
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-21

## D-011 · Free delivery to Sibiu, Șelimbăr and Cisnădie in fixed windows; pickup in shop hours
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Delivery is free, to Sibiu, Șelimbăr and Cisnădie only. Windows: 12:00-15:00 Tuesday to Saturday, 10:00-13:00 Sunday, none Monday. At most 10 deliveries per window, and only as many as the ordered route fits in the window. No product stays more than 2 hours in the car. Pickup is in shop hours: Tuesday to Saturday 10:00-18:00, Sunday 10:00-14:00.
- **Why:** INTERVIEW.md Q15: "Zona Sibiu, Selimbar, Cisnadie, mai departe nu"; Q21: "Livrarea e gratuită"; Q16: "Intre 12-15"; Q33: "Lunea nu se livrează; duminica se livrează între 10 și 13; da, marțea se livrează"; Q22: "maxim 10-15 livrări [...] dacă sunt mai răsfirate, pot fi 4 sau 5"; Q20: "n-ar trebui să stea în mașină mai mult de 2–3 ore"; Q23: "Marți–sâmbătă între 10 și 18, iar duminica doar până la 14". 2 hours is the low end; the user kept 10 deliveries (2026-12-09).
- **Rejected:** 3 hours in the car; a fixed limit of 5 per window; 15 deliveries per window.
- **Evidence:** Q-006, Q-007; INTERVIEW.md (2026-12-06), details relayed by the user on 2026-12-07 in OPEN-QUESTIONS.md; user decision 2026-12-09; windows and the 10 places: backend/app/Services/Feasibility.php; the route and the 2 hours: backend/app/Support/RoutePlanner.php (plan 15)
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-22

## D-012 · Prices per 100 g, shown as an estimate, or per piece, exact; figurines or a special design 35 lei; message free
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Every product is priced per 100 g, except single pieces, priced per piece: 1 to 300 pieces a line, and their price is exact, not an estimate, since nothing is weighed; an order of pieces only shows an exact total, any other order an estimate (Q-028). A cake is ordered at any weight from 1.5 to 4 kg, in 100 g steps. The server computes the estimate from the price, weight and extras; the customer sees that the final price is set at delivery by the real weight and may vary slightly. The message is free; figurines or a special design on a regular cake cost 35 lei. Event cakes are not sold online (D-010).
- **Why:** INTERVIEW.md Q7: "Pret per kilogram, si pe 100g se poate calcula. Personalizarea tortului costa 35 de lei"; Q6: "dimensiunea minima fiind de 1.5kg"; Q18: "maxim 4 kg"; Q26: "E o estimare; clientul e avertizat că prețul poate varia ușor la livrare"; Q27: "Un mesaj simplu e gratuit, figurinele sau un design special costă în plus". The user (2026-12-09): a special design on a regular cake costs 35 lei; only event cakes are separate. MENU.md prices the single pieces per piece ("18 lei/bucată"); the user approved plan 20b, with an exact total on the piece page, on 2026-12-21.
- **Rejected:** A fixed price per size.
- **Evidence:** Q-015, Q-022, Q-017, Q-028; user decision 2026-12-09; plan 20b (2026-12-21); plan 20c (2026-12-22); backend/app/Services/OrderPricing.php; backend/tests/Feature/PiecesTest.php; INTERVIEW.md (2026-12-06), details relayed by the user on 2026-12-07 in OPEN-QUESTIONS.md
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-22

## D-013 · Customer notifications by email
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Customers get an email when an order is confirmed, when they change it, when they cancel it, when it goes into production (sent automatically on the morning of the production day), when it is ready for pickup (on the morning of the pickup day, 2026-12-23) and when the courier is on the way (with the estimated window). Since 2026-12-27 (plan 17) also when the owner proposes another day, when an order is cancelled because its proposal got no answer, when a delivery already being made becomes a pickup (Q-023), and when the last day to collect an order changes because the owner closed it; a customer who accepts a proposal gets the "confirmed" email with the new day. Emails are sent from the queue worker.
- **Why:** The user: "via e-mail".
- **Rejected:** SMS, WhatsApp (cost, provider accounts).
- **Evidence:** Q-010; user decision 2026-12-07; production-day timing: user decision 2026-12-10; the change and cancel emails: user decision 2026-12-22 (plan 10); code: `backend/app/Mail/OrderEmail.php`, queued by `PlaceOrder`, `ChangeOrder`, `CancelOrder` (plan 10); the courier's emails, queued by `CourierRoute` (plan 16); the "ready for pickup" email: user decision 2026-12-23 (plan 14); the production and ready emails: backend/app/Console/Commands/AdvanceOrders.php; the proposal emails: user decision 2026-12-27 (plan 17), queued by backend/app/Services/RescheduleOrders.php, AcceptProposal.php and AdvanceOrders.php
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-28

## D-014 · The owner can do everything a confectioner can
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** Users keep one role each. The owner role includes every confectioner screen and action (the production list and its checklist), on top of its own.
- **Why:** The shop: "yes, the owner who also bakes". Including the confectioner's rights in the owner role keeps the one-column role model already built.
- **Rejected:** Several roles per user (a roles table; more work in the database, login and tests).
- **Evidence:** Q-014; backend/database/migrations/2026_12_05_133235_add_role_to_users_table.php
- **Source:** user (shop interview) · confidence high
- **Confirmed:** 2026-12-07

## D-015 · Fonts are self-hosted from the @fontsource packages
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** The three design fonts (Cormorant Garamond, Montserrat, Pinyon Script) come from the @fontsource npm packages and are bundled by Vite, so the browser loads them from our own domain. Only the weights the tokens use are imported (frontend/src/index.css). No font is loaded from Google or another domain.
- **Why:** The production Content-Security-Policy allows only our own domain (default-src 'self'). The packages are pinned, carry the OFL licence and the Latin Extended set for ă, â, î, ș, ț, and npm audit covers them. The user chose them over committing font files by hand.
- **Rejected:** Google Fonts links (blocked by the CSP, and a third-party request per visit); font files committed by hand (no dependency, but a manual update path).
- **Evidence:** frontend/package.json, frontend/src/index.css:1
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

## D-016 · The theme follows the device's light or dark setting
- **Status:** approved
- **Date:** 2026-12-07
- **Rule:** The app has no theme switch. Every color token is light-dark(light, dark) and :root declares color-scheme: light dark, so the device's setting picks the theme; light when it has none. data-theme="light" or "dark" on <html> forces one (the mocks and screenshots use it).
- **Why:** The user's choice: dark mode where people want it, without a control nobody asked for. One token per color keeps the two themes from drifting apart.
- **Rejected:** always light; a theme switch on screen (not requested).
- **Evidence:** frontend/src/styles/tokens.css
- **Source:** user · confidence high
- **Confirmed:** 2026-12-07

## D-017 · A failed delivery can be picked up the same day, or the order ends
- **Status:** approved
- **Date:** 2026-12-08
- **Rule:** When the courier reports a problem ("nu răspunde" or free text), the delivery is marked unfulfilled and the courier moves on to the next stop. The customer gets an email (D-013) saying they can pick the order up at the shop that day, within shop hours (D-011: until 18:00 Tuesday to Saturday, 14:00 Sunday). Not picked up that day, the order ends. The owner is not notified. There is no deposit to return (D-010).
- **Why:** The user: "the delivery is marked as unfulfilled and then the customer receives a notification about this"; "the customer can come and pick it up in the same day or else the order just ends"; owner told: "no".
- **Rejected:** retrying at the end of the route; a new delivery date; notifying the owner.
- **Evidence:** Q-019; user decision 2026-12-08; backend/app/Services/CourierRoute.php, backend/app/Mail/OrderEmail.php (plan 16); the order ending when nobody picks it up: backend/app/Models/Order.php (isFinished)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-018 · Orders: several products, a customer account, no online payment
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** An order holds one or more products for one date and one fulfilment (delivery or pickup). The customer needs an account to order (sign-up with email and password) and follows, changes and cancels orders from "Comenzile mele", where reschedule proposals are answered too. Nothing is paid online: the customer pays at delivery or pickup. Pickup is chosen by day only, any time in shop hours, with no limit. Until midnight before the production day (D-008) the customer can change anything (products, options, date, delivery or pickup); the server checks the date and capacity again (D-008) and prices the changed and added products at today's price, while a product left as it was keeps the price it was ordered at, even if it is no longer on sale (2026-12-21).
- **Why:** The user (2026-12-10) accepted each recommendation: several products per order, an account to order, "nothing online" for payment, pickup by day only, everything changeable until the day before. The user (2026-12-21, plan 11) accepted that untouched products keep their price.
- **Rejected:** one product per order; ordering as a guest; online payment; pickup time slots.
- **Evidence:** user decision 2026-12-10; D-008, D-010, Q-020; frontend/src/pages/Checkout.tsx; user decision 2026-12-21; backend/app/Services/ChangeOrder.php
- **Source:** user · confidence high
- **Confirmed:** 2026-12-21

## D-019 · Zones are the localities' boundaries; one courier route a day; the catalog is home; three reports
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The delivery zones are the official boundaries of Sibiu, Șelimbăr and Cisnădie from OpenStreetMap, stored as coordinate lists (D-002); the owner does not draw them. There is one courier route per day. The customer's home is the catalog. The owner's reports are orders per product, load per production day, and deliveries on time (inside their window). Made precise 2026-12-30 (plan 18): they show one calendar month at a time, from 12 months back to the month of the last day customers can order for (D-026). Orders per product: the number of orders and the quantity (kg, boxes or pieces), by fulfilment date, without amounts in lei; a hidden product that was ordered is listed too. Load: by production date, against that day's capacity (D-009). On time: delivered inside the delivery window, both ends included, as a share of the deliveries made; one delivered before the window opens is not on time and is shown as "mai devreme", apart from "mai târziu"; failed deliveries (D-017), also when picked up later, and past ones never marked are shown beside the share, not in it. Cancelled and simulated orders (D-027) count in none of the three; orders waiting for the customer count on their proposed day, as for capacity (D-034).
- **Why:** The user (2026-12-10) accepted each recommendation. One person from the shop delivers (INTERVIEW.md Q28); the reports are the brief's three. The user (2026-12-30) approved plan 18 with these answers.
- **Rejected:** zones drawn by the owner on a zones screen; several routes a day; a separate home page; failed deliveries inside the on-time share; a delivery before the window counted as on time.
- **Evidence:** user decision 2026-12-10; D-002, D-007, D-011, Q-016; user decision 2026-12-30 (plan 18); reports: backend/app/Http/Controllers/ReportsController.php, backend/tests/Feature/ReportsApiTest.php, frontend/src/pages/Reports.tsx (C-011)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30

## D-020 · Order statuses; confirmation is automatic
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** An order is "confirmed" as soon as the server accepts its date and capacity (no owner approval), with the D-013 email. Then: "in production" on the morning of the production day; "on the way" → "delivered", or "ready for pickup" (at 10:00 on the pickup day, 2026-12-23) → "picked up"; an order ready for pickup can still be collected on the next day the shop is open (a Sunday order on Tuesday; closed days are skipped), and from the day after that it is shown as "Neridicată" and is finished (2026-12-23; a failed delivery stays same-day, D-017); "unfulfilled" (D-017); "waiting for the customer" while a reschedule proposal is open (Q-020); "cancelled" when the customer cancels in time (D-008), after one confirmation, without giving a reason and with no way back (2026-12-21), or declines a reschedule proposal, or has not answered it by midnight before the new production day (2026-12-27). An order waiting for the customer is not on the production board until its day is accepted (2026-12-27).
- **Why:** The user (2026-12-10) accepted the proposed statuses, automatic confirmation, and cancelling when a customer declines a reschedule proposal. The user (2026-12-21, plan 11): no undo, because the place may already be taken. The user (2026-12-23, plan 14): "if the order is ready on the 24th of february, it can be picked up on the 25th, then it can get noted as 'neridicata'". The user (2026-12-27, plan 17): "cancel" when nobody answers; nothing is paid in advance, so a cake nobody agreed to would be the shop's loss.
- **Rejected:** making an order whose proposal got no answer; the owner approving each order before it is confirmed.
- **Evidence:** user decision 2026-12-10; D-008, D-013, D-017, Q-020; user decisions 2026-12-21 and 2026-12-23 (plan 14); backend/app/Console/Commands/AdvanceOrders.php; backend/app/Services/CancelOrder.php; backend/app/Services/AcceptProposal.php and backend/tests/Feature/AnswerProposalTest.php (plan 17); frontend/src/pages/MyOrders.tsx
- **Source:** user · confidence high
- **Confirmed:** 2026-12-28

## D-021 · Contact: the phone number is given with each order; sign-up asks name, email, password
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** Sign-up asks for name, email and password, and a required checkbox "Am cel puțin 16 ani"; the login page links to it. Only people aged 16 or over can create an account, and so order (D-018); the server refuses a sign-up without the checkbox. No birth date is stored. The customer confirms the email address with a link sent at sign-up, valid 24 hours, before they can place, change or cancel an order (resent at most once a minute and 5 times a day; at most 100 links a day for the whole shop, the rest asked again after midnight; the link email does not show the name typed at sign-up); an account never confirmed in its 24 hours gives its address to the next sign-up; staff accounts, and accounts made before this rule, count as confirmed. Each order asks for a phone number (required) and, optionally, a different recipient's name, for a cake sent as a gift. The courier sees the phone with each stop and can call ("Sună").
- **Why:** The user (2026-12-10): "the phone number should be added when you order"; "only users 16+ can create an account and order", with a checkbox rather than a birth date (less personal data); the courier must be able to call when a customer does not answer (D-017).
- **Rejected:** a phone number on the account; a birth date on the account.
- **Evidence:** user decision 2026-12-10; D-017, D-018; the email confirmation: Q-029, user decision 2026-12-22 (plan 10b)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-22

## D-022 · Frontend libraries: react-router and leaflet
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The SPA uses react-router for its screens, links from emails and the back button, and leaflet for the courier's map, with OpenStreetMap tiles (D-007). No other map or router library.
- **Why:** The user (2026-12-10): "add both"; the app has about 14 screens, and the approved DS-cake-courier mock has a map.
- **Rejected:** a hand-written router; a route list without a map.
- **Evidence:** user decision 2026-12-10; docs/PLAN.md plans 4 and 16; frontend/src/App.tsx; frontend/src/components/RouteMap.tsx
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-023 · Emails go through Brevo
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** On the live site the queue worker sends emails through Brevo's SMTP. Its login lives only in the server's .env (MAIL_* in .env.production.example, left empty). The sender is an address created for the project and verified in Brevo, named "Cofetăria Doi Frați"; the address too lives only in the server's .env. Locally and in tests emails go to the log or Mail::fake; no real email is sent.
- **Why:** The user (2026-12-10) chose an email-sending service, Brevo, over the shop's own mailbox.
- **Rejected:** the shop's own email account.
- **Evidence:** user decision 2026-12-10; the sender: user decision 2026-12-22 (plan 10); D-013; `backend/config/mail.php` (smtp by default, so the live site never writes emails to the log), `.env.production.example`, `docker-compose.yml` (log and sync locally), `docs/DEPLOY.md` step 10 (plan 10)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-024 · When a day is over capacity, the orders placed last move
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** When the owner lowers a day's capacity, the orders that no longer fit are the ones placed last. The same proposals are made for the orders due on or made on a day the owner closes, and for the deliveries of a day without deliveries. Each order gets a proposal for the nearest feasible date, earlier or later, the earlier one on a tie; the owner can change it and sends the proposals together with the save, all or nothing (2026-12-27). The order takes its place on the proposed day at once and waits for the customer, who accepts, picks another feasible day or cancels (D-020); a day changed again meanwhile replaces the proposal. An order already being made (its production day is today or before) never moves: on a day without deliveries it becomes a pickup the same day, with an email and no answer needed (Q-023), and a day that has such orders cannot be closed. An order with no feasible date in the 60 days (D-026) keeps its day, and the calendar refuses the change and gives its number.
- **Why:** The user (2026-12-10): "the ones placed last, each customer then gets the nearest possible date". The user (2026-12-27, plan 17): "pickup, cancel, closest day, approved": a cake is more use the day before a party than after it.
- **Rejected:** proposing only later days.
- **Evidence:** user decisions 2026-12-10 and 2026-12-27 (plans 12 and 17); Q-020, Q-023; DS-cake-owner-calendar; backend/app/Services/RescheduleOrders.php, backend/app/Services/ChangeCalendar.php, backend/app/Services/Feasibility.php (`places`), backend/tests/Feature/RescheduleOrdersTest.php
- **Source:** user · confidence high
- **Confirmed:** 2026-12-28

## D-025 · The owner marks pickups from "Comenzi ridicate astăzi"
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The production board has a section "Comenzi ridicate astăzi", visible to the owner only, listing the day's pickup orders, those still uncollected from the last open day, marked with their day (added 2026-12-23), and the day's unfulfilled deliveries (D-017); the owner marks each one picked up. Each shows the order number, the customer's name, the recipient's name when one was given, the account's email, the phone and the products (added 2026-12-21). "Anulează" puts a picked-up order back as it was, for the rest of that day (added 2026-12-21). A confectioner does not see any of it.
- **Why:** The user (2026-12-10): "the owner from a 'Comenzi ridicate astazi' on the production board". The user (2026-12-21, plan 13) listed what the owner needs for each pickup and approved "Anulează", for a mistaken tap.
- **Rejected:** the confectioner marking pickups.
- **Evidence:** user decisions 2026-12-10, 2026-12-21 and 2026-12-23 (plan 14); D-014, D-017; DS-cake-production; C-008, backend/app/Http/Controllers/PickupController.php, frontend/src/pages/Production.tsx
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-026 · Shop location, ordering horizon and route timings
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The courier's route starts and ends at the shop, Strada Octav Doicescu nr. 2, Cisnădie. Customers can order up to 60 days ahead. The route assumes 25 km/h and 5 minutes at each stop. The "în producție" email (D-013) goes out at 10:00 on the production day.
- **Why:** The user (2026-12-10) gave the shop's address, the 60-day horizon, 25 km/h and 5 minutes per stop, and 10:00.
- **Evidence:** user decision 2026-12-10; D-007, D-011, D-013; the shop, 25 km/h and 5 minutes per stop: backend/app/Support/RoutePlanner.php (plan 15); the 60 days: backend/app/Services/Feasibility.php (plan 2); the 10:00 email: backend/app/Console/Commands/AdvanceOrders.php (plan 14)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-027 · 8 March is simulated with 40 generated orders against a capacity of 25
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** A command creates 40 simulated orders for Sunday 7 March 2027 (Q-021) while the day's capacity allows 25, the example in the P34 brief. The orders are marked as simulation, are removed with one command, and never count in the reports. The owner works through them in the app (raises capacity, sends reschedule proposals) and writes the conclusion in INTERVIEW.md.
- **Why:** The user (2026-12-10) agreed to a generated simulation and chose the brief's numbers ("De 8 martie se acceptă 40 de comenzi când se pot face 25") over an estimate from the owner.
- **Rejected:** an estimate from the owner for the number of orders.
- **Evidence:** user decision 2026-12-10; catalog-de-proiecte-web.md, P34 "Context real"; Q-021; no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30

## D-028 · Photos are deleted 30 days after the order is fulfilled
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** Reference photos and delivery photos are kept until 30 days after the order is fulfilled or ends, then a scheduled job deletes them. Only the order's customer and the staff can see them.
- **Why:** The user (2026-12-10) agreed to keep photos 30 days; they are personal data, so they are kept no longer than needed.
- **Evidence:** user decision 2026-12-10; D-010, D-017; backend/app/Console/Commands/DeleteOldPhotos.php (plan 14), scripts/test-photo-storage.sh
- **Source:** user · confidence high
- **Confirmed:** 2026-12-23

## D-029 · The app runs on Romanian time
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** Laravel's timezone is Europe/Bucharest (APP_TIMEZONE, default Europe/Bucharest), so now(), today() and the scheduler use Romanian time, including the summer and winter clock change. Calendar days (production, fulfilment, closed, busy, no-delivery) are stored as plain dates. The server's own clock may stay on UTC.
- **Why:** The shop's days and times are local: the production day is the day before (D-009), the windows and shop hours (D-011), the 10:00 email (D-026). In UTC they would be two hours off in winter and three in summer. The user approved it on 2026-12-10.
- **Rejected:** storing everything in UTC and converting at every date calculation (one forgotten conversion is a bug at midnight).
- **Evidence:** user decision 2026-12-10; backend/config/app.php ('timezone' => 'UTC' today); docs/PLAN.md plan 1
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-030 · Product names and descriptions, and emails, are in Romanian only
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** The owner types product names and descriptions in Romanian; the English UI shows them in Romanian, next to the translated category name. No translation service and no English product fields. Emails to customers are in Romanian only, so the customer's language is not stored on the account. The app's own screen text stays bilingual (D-005).
- **Why:** The user (2026-12-10): "let's keep translation as out of scope now", and chose Romanian-only emails over storing each customer's language.
- **Rejected (for now):** DeepL or Azure AI Translator on save; English typed by hand; users.locale for emails in the customer's language.
- **Evidence:** user decision 2026-12-10; docs/PLAN.md plans 1, 7 and 10
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-031 · Two Laravel advisories with miswritten version ranges are ignored in the audit
- **Status:** approved
- **Date:** 2026-12-10
- **Rule:** `composer audit` ignores exactly two advisories, by ID, listed in backend/composer.json (`config.audit.ignore`) with their reason: PKSA-4hy6-m98j-dz9f ("Unauthorized Data Destruction", range `>=12.45.0|<13.27.0`) and PKSA-8qx3-n5y5-vvnd ("File Validation Bypass", range `<11.44.1|>=12|<12.1.1`). In Composer `|` means "or", so both ranges match every Laravel 13 version, although the fixes shipped in 13.27.0 and 12.1.1. Every other advisory still fails CI. Remove both entries once the advisory data is corrected.
- **Why:** On 2026-12-10 six real advisories against Laravel 13.45.0 were fixed in 13.46.0, but Composer refused to install any Laravel 13 version because of these two ranges, so CI was red on every branch. The user chose to ignore the two and update (option a).
- **Rejected:** waiting for the advisory data to be corrected (CI red, nothing merges); turning off Composer's security blocking.
- **Evidence:** user decision 2026-12-10; backend/composer.json (config.audit.ignore); backend/composer.lock (laravel/framework v13.46.0); `composer audit` exit 0
- **Source:** user · confidence high
- **Confirmed:** 2026-12-10

## D-032 · A box is priced per 100 g of its weight
- **Status:** approved
- **Date:** 2026-12-13
- **Rule:** A box of prăjituri, tarts, eclairs or sărățele is priced per 100 g × the box weight the owner enters for that product × the number of boxes, shown as an estimate like a cake (D-012). A box product without a weight cannot be ordered.
- **Why:** The user (2026-12-13): "for the boxes, the price is per 100 grams" (Q-017). The weight of each box is still to come from the shop's menu.
- **Rejected:** a fixed price per box.
- **Evidence:** user decision 2026-12-13; Q-017; products.box_weight_g (backend/database/migrations/2026_12_11_100002_create_products_table.php:22); no pricing code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-21

## D-033 · Each delivery zone is the administrative unit, its largest part only; its boundary counts as inside
- **Status:** approved
- **Date:** 2026-12-13
- **Rule:** The zones are the administrative units in OpenStreetMap: Sibiu municipality, the commune of Șelimbăr with its villages, and the town of Cisnădie with Cisnădioara (D-019). A unit made of separate parts keeps only its largest part, the town itself: Sibiu's separate mountain part (Păltiniș) is not a zone. A point exactly on a zone's outer boundary counts as inside.
- **Why:** The user (2026-12-13): "administrative units" (Q-024) and "inside" (Q-025). The user (2026-12-13) answered "no" to Păltiniș as a free delivery zone (Q-026). The administrative units are the official boundaries D-019 names, one clean OSM relation each; the boundary rule keeps the edge from refusing a free delivery.
- **Rejected:** the built-up area only (mapped less reliably in OSM); a boundary point counted as outside.
- **Evidence:** user decision 2026-12-13; Q-024, Q-025, Q-026; backend/database/data/delivery-zones.geojson (relation 9846497 has two parts)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-13

## D-034 · What counts against capacity, and how dates are counted
- **Status:** approved
- **Date:** 2026-12-13
- **Rule:** Every order except a cancelled one uses capacity on its production day, including orders waiting for the customer's answer (D-024) and unfulfilled ones; simulated orders (D-027) use the real capacity of their day. Notice and the 60-day horizon (D-026) count calendar days with no hour cut-off, both ends inclusive. A closed production day blocks the order even when the fulfilment day is open. Estimates round half-up to the nearest ban.
- **Why:** The user confirmed these as the assumptions of plan 2 (2026-12-13: "approve all, confirm everything"). CONTEXT.md "Closed day": no production or fulfilment.
- **Rejected:** none considered.
- **Evidence:** user decision 2026-12-13; docs/PLAN.md plan 2; no capacity code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30

## D-035 · Fixed Romanian paths; guests browse the catalog
- **Status:** approved
- **Date:** 2026-12-14
- **Rule:** Screens have fixed Romanian paths, the same in both languages: /catalog, /comenzile-mele, /productie, /calendar, /rapoarte, /traseu, /autentificare, /cont-nou (sign-up, added 2026-12-14 with plan 5), /catalog/<id> (a product page, for guests and customers) and /comanda (the order being built, customers only; a guest is sent to log in), both added 2026-12-14 with plan 6, and /produse (the owner's menu and prices, owner only, in the nav as "Produse"), added 2026-12-16 with plan 7; emails link to them. A guest can browse the catalog without an account; login is asked for at checkout (D-018). Until plan 18, a screen not built yet was reachable from the menu and showed "în pregătire"; /rapoarte is the last one, so that page is removed with it (2026-12-30). A user on another role's page is sent to their own start page; after login, the user returns to the page they asked for when their role allows it.
- **Why:** The user's answers 2026-12-14 to plan 4's questions 3, 4 and 5, and the plan's assumptions A2 and A3, confirmed the same day. Fixed paths keep links in old emails working whatever the language. "Produse" and not "Meniu" (the user, 2026-12-16): on phones the header button is already called "Meniu".
- **Rejected:** paths per language; the login form as the first screen for a guest; links shown only once a screen is built.
- **Evidence:** user decision 2026-12-14; docs/PLAN.md plans 4, 6, 7 and 18 (user decision 2026-12-30); DS-cake-shell; frontend/src/routes.ts
- **Source:** user · confidence high
- **Confirmed:** 2026-12-30

## D-036 · Password strength: 8 to 72 characters, lower and upper case, a digit and a symbol
- **Status:** approved
- **Date:** 2026-12-14
- **Rule:** A new password has at least 8 characters, with at least one lowercase letter, one uppercase letter, one digit and one symbol, and at most 72 (bcrypt's limit, D-004). The server checks it; the sign-up form shows the rule under the field and the same rule as the error.
- **Why:** The user (2026-12-14): "min 8 character, at least one lowercase and one uppercase letter, a number and a special symbol".
- **Rejected:** Laravel's default (8 characters, nothing else); checking passwords against a breach list (an outside service on every sign-up).
- **Evidence:** user decision 2026-12-14; DS-cake-signup (?state=password); no sign-up code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-14

## D-037 · A reference photo stays in the browser until the order is sent, then is shrunk and kept private
- **Status:** approved
- **Date:** 2026-12-14
- **Rule:** The reference photo picked on a cake page is kept in the browser with its basket item (IndexedDB) and uploaded with the order when it is placed. Only JPEG, PNG or WebP files up to 10 MB are accepted; the browser checks when the photo is picked, then shrinks it to at most 1600 px on the long side before sending it; the server checks the content again when the order is placed and takes at most 2 MB a photo (changed 2026-12-16: before, 10 MB). On the server the photos are private files in their own Docker volume, never in the public one (D-039); only the staff and the order's own customer can open them (D-028), through the API after a role check (added 2026-12-21, plans 13 and 11; the customer has no screen for it). Logging out empties the basket and deletes its photos from the browser (changed 2026-12-15: before, they stayed).
- **Why:** The order does not exist yet when the photo is picked (D-018: the basket is kept in the browser); the user approved plan 6 with these answers on 2026-12-14. Emptying at logout (the user, 2026-12-15, after the security review of PR #26): on a shared computer the next person would find the previous customer's lines and photos. Shrinking and the private volume (the user, 2026-12-16, plan 9): PHP takes 2 MB a file, shrinking also drops the photo's location data, and without a volume each deploy would delete the photos.
- **Rejected:** larger upload limits in PHP (a 1 GB server); uploading the photo to a temporary area on the server before the order exists; moving the photo field to checkout (a change to the approved DS-cake-order mock); keeping the basket after logout.
- **Evidence:** user decision 2026-12-14 (plan 6); DS-cake-order; D-028 (photos deleted 30 days after fulfilment); frontend/src/basket.tsx, frontend/src/photos.ts, frontend/src/pages/Product.tsx (PHOTO_TYPES, PHOTO_MAX_BYTES); backend/app/Services/PlaceOrder.php, docker-compose.prod.yml (volume customer_photos), scripts/test-photo-storage.sh; frontend/src/resizePhoto.ts, frontend/src/pages/Checkout.tsx (shrunk before sending); backend/app/Http/Controllers/ProductionController.php (opening them, C-008)
- **Source:** user · confidence high
- **Confirmed:** 2026-12-21

## D-038 · A product is hidden, never deleted; its category is fixed; a box needs a weight; a piece has a price per piece
- **Status:** approved
- **Date:** 2026-12-16
- **Rule:** The owner adds, edits, hides and shows products; a product is never deleted. Its category is chosen when it is added and cannot be changed later: a product in the wrong category is hidden and added again. A box product must have a box weight; a cake and a single piece have none. A single piece has a price per piece instead of one per 100 g; a piece's weight goes in its description. A new product goes on sale at once unless the owner unticks "Se vinde pe site", and appears last in its category. Only the owner edits the menu, not the confectioner. Technical limits, not shop rules: name 120 characters, description 1000, price up to 9999.99 lei per 100 g or per piece, box weight up to 100 kg.
- **Why:** Orders keep pointing at their products. Capacity is counted through the product's current category, so moving a product would change the load of days already booked. A box is priced by its weight (D-032). The user approved plan 7 with these answers on 2026-12-16, and single pieces, with their weight in the description, with plan 20b on 2026-12-21.
- **Rejected:** deleting products; moving a product to another category.
- **Evidence:** user decision 2026-12-16 (plan 7); plan 20b (2026-12-21); backend/tests/Feature/PiecesTest.php; backend/app/Services/Feasibility.php (load); backend/database/migrations/2026_12_11_100002_create_products_table.php; backend/app/Http/Controllers/MenuController.php; backend/tests/Feature/MenuTest.php; frontend/src/pages/Products.tsx
- **Source:** user · confidence high
- **Confirmed:** 2026-12-21

## D-039 · Product photos are public files in a Docker volume, served by Caddy
- **Status:** approved
- **Date:** 2026-12-16
- **Rule:** The owner's product photos are shrunk in the browser to at most 1600 px on the long side, then uploaded; the server accepts only JPEG, PNG or WebP up to 2 MB and checks the file's content. In production they live in a Docker volume on the VM, writable by the app and read-only for Caddy, which serves them under /storage. Replacing a photo deletes the old file. The volume is public: customers' reference photos and delivery photos (D-028) never go in it.
- **Why:** Production had nowhere to keep uploaded files, so each deploy would have deleted them. One shop's photos fit on the VM's disk, with no new account or secret key. Shrinking keeps the catalog light on phones, drops the location data and fits PHP's default 2 MB upload limit. The user approved it on 2026-12-16.
- **Rejected:** resizing on the server (a new PHP extension); serving photos through PHP (a PHP process per image on a 1 GB server); photos in the database; outside storage or a CDN (Azure Blob Storage, Cloudflare), not needed at this size.
- **Evidence:** user decision 2026-12-16 (plan 7); INTERVIEW.md (permission to use the shop's photos); docker-compose.prod.yml (volume product_photos); deploy/Caddyfile; frontend/src/resizePhoto.ts; backend/app/Http/Controllers/MenuController.php (photo); scripts/test-photo-storage.sh
- **Source:** user · confidence high
- **Confirmed:** 2026-12-16

## D-040 · Address lookup: only the street and town are sent; a known street in a zone is enough
- **Status:** approved
- **Date:** 2026-12-16
- **Rule:** Only the street and the town of a delivery address are sent for lookup (D-007), never the house number, flat or phone. An address is accepted when its street is found in a delivery zone, even if the house number is unknown. When the address is not found or the service is down, delivery is refused and the customer is offered pickup or another try. The customer sees the matched street and town, with the OpenStreetMap credit.
- **Why:** The user's answers for plan 8 (2026-12-16): "accept it, at least the street is fine"; "street and town only". The public server's policy asks not to submit personal data, and a street and town do not identify a home. Accepting an unchecked address could promise a delivery outside the zones (D-011).
- **Rejected:** sending the house number; Geoapify or OpenCage (an account and a secret key); our own Nominatim server (needs at least 2 GB of memory); a street list kept in the project.
- **Evidence:** user decision 2026-12-16 (plan 8); backend/app/Services/AddressLookup.php; backend/tests/Unit/AddressCleanupTest.php; backend/tests/Feature/AddressCheckTest.php; the screen part is plan 9, no code yet
- **Source:** user · confidence high
- **Confirmed:** 2026-12-20

## D-041 · How the checkout calendar shows why a day cannot be picked
- **Status:** approved
- **Date:** 2026-12-20
- **Rule:** The checkout calendar (DS-cake-checkout) words each reason of C-007's preview: `monday` and `closed` → "închis"; `full` → "complet"; `no_delivery` and `window_full` → "fără livrare", with the legend "încearcă ridicarea"; `too_soon` and `too_far` → the day is only struck through, without a word. Only a day without a reason can be picked.
- **Why:** The user approved the plan 9b assumption on 2026-12-20. A full delivery window can still leave room for pickup that day, so `window_full` gets the same advice as a no-delivery day.
- **Rejected:** `window_full` shown as "complet" (it would hide that pickup may still be possible).
- **Evidence:** user decision 2026-12-20 (plan 9b); C-007; DS-cake-checkout (legend); frontend/src/pages/Calendar.tsx
- **Source:** user · confidence high
- **Confirmed:** 2026-12-21
