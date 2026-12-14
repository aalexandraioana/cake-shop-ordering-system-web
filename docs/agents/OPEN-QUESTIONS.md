# Open questions — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> Unknowns. Work that depends on an open question is out of scope until it is
> answered. Only the user answers; an agent never answers by guessing. An agent may
> write a `Proposed answer` the evidence supports; the question stays
> `investigating` until the user confirms it.
> Answered entries stay, with the answer and date, and usually become a D- or PATTERN-.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Which real shop is the client, and who is the contact for the interview? · _answered_
- Q-002 · Which stack: backend framework, frontend, language? · _answered_
- Q-003 · Which relational database (PostgreSQL, MySQL or MariaDB)? · _answered_
- Q-004 · Which host serves the live HTTPS URL (AWS, Render, Railway, Fly.io, VPS…)? · _answered_
- Q-005 · How many capacity units does each product consume, and what is the daily capacity per category? · _answered_
- Q-006 · Which products are perishable, and what is their maximum transport time? · _answered_
- Q-007 · Which delivery zones (polygons), fees, delivery windows and per-window delivery limits does the shop use? Is pickup offered? · _answered_
- Q-008 · Which holidays block or raise capacity, and by how much? · _answered_
- Q-009 · Which geocoding and map service, and which distance source for the route (real or estimated)? · _answered_
- Q-010 · Which channel sends notifications (email, SMS, WhatsApp, in-app)? · _answered_
- Q-011 · Sessions or JWT for authentication, and which password hash (bcrypt or argon2)? · _answered_
- Q-012 · How do we take screenshots of the app? · _answered_
- Q-013 · What visual identity does the app use (the shop's brand colors and fonts, or our own)? · _answered_
- Q-014 · Does any person at the shop need more than one role (for example owner and confectioner)? · _answered_
- Q-015 · What is the price per kilogram of each cake, and is the price at ordering final or an estimate settled at the real weight? · _answered_
- Q-016 · Who delivers today, and who would use the courier and confectioner screens? · _answered_
- Q-017 · Which products go on the site, and can we get the menu with photos and prices? · _investigating_
- Q-018 · Can the shop give a real week of orders from its notebook, anonymized, for ORDERS.md?
- Q-019 · What happens after the courier reports a problem (the customer doesn't answer)? · _answered_
- Q-020 · When an order no longer fits after the owner changes a day, who accepts the new date? · _answered_
- Q-021 · 1 and 8 March 2027 fall on a Monday, when the shop has no delivery windows or opening hours. Does it open those days? · _answered_
- Q-022 · How does a customer ask for a special design on a regular cake, and is the 35 lei charged once when it comes with figurines? · _answered_
- Q-023 · When the person who delivers is ill, what happens to that day's deliveries?
- Q-024 · Which territory is each delivery zone: the administrative unit, or only the built-up town? · _answered_
- Q-025 · Is an address exactly on a zone's outer boundary inside or outside the zone? · _answered_
- Q-026 · Sibiu's administrative unit has a separate part in the mountains, most likely Păltiniș. Is it a free delivery zone? · _answered_
- Q-027 · How long can the message written on a cake be?

---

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

## Q-005 · How many capacity units does each product consume, and what is the daily capacity per category?
- **Status:** answered 2026-12-07
- **Blocks:** the capacity rule (twist), its tests
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-06, INTERVIEW.md):** no unit or daily numbers yet. Q9: "Pentru o comanda obisnuita, in jur de 8 ore, pregatim in general produsele cu o zi inainte de data livrarii". Q12: "Ce depaseste capacitatea de productie, refuzam".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "if there are standard cakes (max 4kgs), then about 20-30 cakes"; "eclairs, tarts, prajituri take less, so maybe at least 50 boxes of each"; "a 3kg cake is still not really big, so it takes about as much as a 1,5kg cake. only huge, tiered cakes or with intricate decorations take more, but they're out of scope".
- **Answer:** a cake from 1.5 to 4 kg is 1 unit, whatever its weight; daily capacity 20 cakes (the low end of 20-30), and 50 boxes each of eclairs, tarts and prăjituri. Counted on the production day.
- **Recorded as:** D-009

## Q-006 · Which products are perishable, and what is their maximum transport time?
- **Status:** answered 2026-12-07
- **Blocks:** route ordering, its tests
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-06, INTERVIEW.md):** Q10: "Termenul de valabilitate este de 72h". That is shelf life, not time in the car.
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "a product shouldn't stay in the car for more than 2-3 hours with refrigeration conditions".
- **Answer:** every product, at most 2 hours in the car (the low end).
- **Recorded as:** D-011

## Q-007 · Which delivery zones (polygons), fees, delivery windows and per-window delivery limits does the shop use? Is pickup offered?
- **Status:** answered 2026-12-07
- **Blocks:** zone validation, feasible windows, route
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-06, INTERVIEW.md):** Q15: "Zona Sibiu, Selimbar, Cisnadie, mai departe nu". Q16: "Intre 12-15 pentru comenzi standard facute cu 2-3 zile inainte". Q1: pickup is offered ("posibilitatea de preluare direct din cofetarie sau livrare la domiciliu").
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** Cisnadie: "in". Fee: "delivery is not free". Window limit: "maximum 10 deliveries, more only if they're really close by; if they're more spread out, could be 4 or 5". Shop hours (pickup): "tuesday - saturday from 10 am to 6 pm and on sundays only until 2 pm".
- **Answer:** zones Sibiu, Șelimbăr, Cisnădie, free delivery; window 12-15 Tuesday to Saturday (Tuesday orders are produced on Monday, while the shop is closed to customers), 10-13 on Sunday, none on Monday; at most 10 deliveries in it, and only as many as the ordered route fits in the window; pickup during shop hours.
- **Interview detail 2 (2026-12-06, relayed by the user 2026-12-07):** fee: "the delivery fee is free actually" (replaces "delivery is not free"); "no deliveries on monday either, also deliveries on sunday from 10-13".
- **Interview detail 3 (2026-12-06, relayed by the user 2026-12-07):** "yes, there are deliveries on tuesdays".
- **Recorded as:** D-011

## Q-008 · Which holidays block or raise capacity, and by how much?
- **Status:** answered 2026-12-07
- **Blocks:** holiday capacity, the 8 March simulation
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-06, INTERVIEW.md):** Q12: busiest are "Craciun, Valentine's Day, 1 martie, 8 martie, perioadele de nunti, botezuri si petrecerile de sfarsit de an ale firmelor"; "s-ar putea sa fie nevoie de o marja mai mare de standardul de 2-3 zile". Q13: "Poate ore in plus, dar in principal incercam sa ne pregatim din timp"; no reduced menu. Q14 (blocked): "Zilele de concediu, de obicei candva pe timpul verii, plus anumite sarbatori legale, cum ar fi 1 decembrie si de Craciun".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** closed days: "depends on the year, generally a one or two week break in the summer, also generally during winter holidays and easter"; busy days: "maybe the capacity can be doubled by preparing efficiently and anticipating increasing volumes"; notice before them: "maybe a bit more ahead, 3-4 days".
- **Answer:** the owner blocks dates in the app each year; on busy days the owner raises capacity, up to double; orders for busy days need 4 days' notice (the high end, to protect capacity).
- **Follow-up (the user, 2026-12-10):** Easter: "the same principles apply. like for Christmas, 8th of march etc". Easter is a busy day like the others (4 days' notice, capacity up to double, D-008, D-009); like Christmas, any day the shop closes around it is a closed day the owner sets each year (D-009).
- **Recorded as:** D-008, D-009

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

## Q-015 · What is the price per kilogram of each cake, and is the price at ordering final or an estimate settled at the real weight?
- **Status:** answered 2026-12-07
- **Blocks:** server-side price calculation, the catalog's "de la — lei", the price-tampering test
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q6: "Marime, dimensiunea minima fiind de 1.5kg, insa este destul de greu de fixat un pret pe dimensiune [...] clientul poate cere un tort de 2kg, dar in final sa iasa un tort de 2.1 sau 2.2kg". Q7: "Pret per kilogram"; "Personalizarea tortului costa 35 de lei".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "everything is priced per 100 grams"; weight: "any weight"; "it's an estimate, the customer is warned that the price may slightly vary on delivery"; "the message is free, the figurines or special design is more expensive".
- **Still needed:** the price per 100 g of each product;  how boxes of eclairs, tarts and prăjituri are sold (a box's weight); the user will ask the shop.
- **Interview detail 2 (2026-12-06, relayed by the user 2026-12-07):** figurines cost 35 lei: "yes".
- **Answer:** the price is per 100 g; a cake is ordered at any weight from 1.5 to 4 kg; the price shown is an estimate, with a notice that it may vary slightly at delivery; the message is free; figurines cost 35 lei.
- **Recorded as:** D-012

## Q-016 · Who delivers today, and who would use the courier and confectioner screens?
- **Status:** answered 2026-12-07
- **Blocks:** the courier app, the roles, the route
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q17: "Clientul ar trebui sa o vada si un administrator care sa poata gestiona si meniul care se schimba ocazional". The brief requires the confectioner and courier roles too.
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** delivery: "someone from the shop"; production list: "the confectioners".
- **Answer:** a shop employee delivers and uses the courier screens; the confectioners use the production list.
- **Recorded as:** D-011, D-014

## Q-017 · Which products go on the site, and can we get the menu with photos and prices?
- **Status:** investigating
- **Blocks:** the catalog, seed data, the catalog mock's content
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q5: "prajituri, tarte, eclere, dar si torturi si candy bar-uri"; "as adauga doar comenzi de produse rulate zilnic, nu comenzi pentru evenimente mari". Q6 (cake options): size from 1.5 kg, "Se poate adauga si un mesaj personalizat, eventual diverse figurine pentru copii".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "only standard products, for candy bars and cakes for big events -> in-person/by phone ordering"; options: "cannot be chosen, maybe only a text box for observations, the recipes are standard".
- **Interview detail 2 (2026-12-06, relayed by the user 2026-12-07):** a customer may upload a reference photo: "yes".
- **Still needed:** the product list with photos and the price per 100 g of each; the weight of each box; the user will ask the shop.
- **Partial answer (the user, 2026-12-13):** "for the boxes, the price is per 100 grams": a box of prăjituri, tarts or eclairs is priced per 100 g, like a cake. Recorded as D-032.
- **Answer:** the site sells standard products only; no flavour or sponge options; every product has a notes field; a cake adds weight, message, figurines and an optional reference photo.
- **Recorded as:** D-010 (scope); the menu is still needed

## Q-018 · Can the shop give a real week of orders from its notebook, anonymized, for ORDERS.md?
- **Status:** open
- **Blocks:** ORDERS.md, the live data the Definition of Done asks for, the route test on real addresses
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q2: orders are written "Intr-o agenda".
- **Follow-up (2026-12-07, the user):** "this is to be settled later".

## Q-019 · What happens after the courier reports a problem (the customer doesn't answer)?
- **Status:** answered 2026-12-08
- **Blocks:** the courier's problem flow, the customer's and owner's notices, rescheduling
- **Who answers:** the shop owner
- **Context:** the brief asks for reporting problems ("nu răspunde") but not what follows: wait and retry at the end of the route, return the order to the shop, call the owner. The courier mock (DS-cake-courier) only records the problem until this is answered.
- **Answer (the user, 2026-12-08):** "the delivery is marked as unfulfilled and then the customer receives a notification about this". The notification goes by email (D-013).
- **Follow-up (the user, 2026-12-08):** what the customer can do next: "the customer can come and pick it up in the same day or else the order just ends"; is the owner told: "no".
- **Recorded as:** D-017


## Q-020 · When an order no longer fits after the owner changes a day, who accepts the new date?
- **Status:** answered 2026-12-08
- **Blocks:** reschedule proposals, the owner's calendar (DS-cake-owner-calendar), the customer's emails
- **Who answers:** user
- **Context:** the brief asks the app to propose new dates instead of cancelling when capacity changes or the courier is ill, but not who decides.
- **Answer (the user, 2026-12-08):** the owner reviews each proposal and sends it; the customer gets an email and accepts the new date or picks another feasible one. Until then the order shows it is waiting for the customer.

## Q-021 · 1 and 8 March 2027 fall on a Monday, when the shop has no delivery windows or opening hours. Does it open those days?
- **Status:** answered 2026-12-08
- **Blocks:** the 8 March simulation the Definition of Done asks for, holiday capacity for 1 and 8 March
- **Who answers:** the shop owner
- **Context:** D-011 has no windows and no pickup on Monday, and D-009 produces the day before, so an order for Monday 8 March cannot be placed today. If the shop opens, it needs that day's windows, pickup hours and capacity (made on Sunday 7 March).
- **Answer (the user, 2026-12-08):** "if it's on monday it doesn't open, but we can simulate the 7th maybe because it's right before". The shop stays closed on Monday 8 March 2027; the 8 March simulation runs on Sunday 7 March 2027 (delivery 10:00-13:00, pickup until 14:00, made on Saturday 6 March). D-011 and D-009 stay as they are.

## Q-022 · How does a customer ask for a special design on a regular cake, and is the 35 lei charged once when it comes with figurines?
- **Status:** answered 2026-12-09
- **Blocks:** the cake order form, the price estimate (D-012)
- **Who answers:** the shop owner
- **Context:** INTERVIEW.md Q27: "Un mesaj simplu e gratuit, figurinele sau un design special costă în plus." The user (2026-12-09): a special design on a regular cake costs 35 lei, like figurines; only big event cakes are handled separately. Not known: whether the form gets a "special design" choice or the customer describes it in the notes or the reference photo, and whether figurines plus a special design cost 35 or 70 lei.
- **Answer (the user, 2026-12-09):** one choice, "figurines or a special design", +35 lei once; the customer describes it in the notes or the inspiration photo.
- **Recorded as:** D-012, DS-cake-order

## Q-023 · When the person who delivers is ill, what happens to that day's deliveries?
- **Status:** open
- **Blocks:** the twist's "un curier se îmbolnăvește" case: which orders stay feasible, the reschedule proposals, the owner calendar
- **Who answers:** the shop owner
- **Context:** the brief asks the app to recalculate and propose reschedules when a courier is ill. The shop has no courier of its own: "Cineva de la cofetărie" delivers (INTERVIEW.md Q28). Not known: whether someone else delivers that day, the deliveries become pickups at the shop, or the orders move to another day (Q-020: the owner sends the proposals, the customer accepts).

## Q-024 · Which territory is each delivery zone: the administrative unit, or only the built-up town?
- **Status:** answered 2026-12-13
- **Blocks:** plan 3 (the zone boundaries)
- **Who answers:** the user
- **Context:** D-019 says the zones are "the localities' official boundaries" from OpenStreetMap. In OSM these are administrative units: the commune of Șelimbăr also covers its villages (Bungard, Mohu, Rusciori, Veștem), and the town of Cisnădie covers Cisnădioara.
- **Answer (the user, 2026-12-13):** "administrative units": each zone is the whole administrative unit, its villages included.
- **Recorded as:** D-033

## Q-025 · Is an address exactly on a zone's outer boundary inside or outside the zone?
- **Status:** answered 2026-12-13
- **Blocks:** plan 3 (the point-in-polygon rule)
- **Who answers:** the user
- **Answer (the user, 2026-12-13):** "inside".
- **Recorded as:** D-033

## Q-026 · Sibiu's administrative unit has a separate part in the mountains, most likely Păltiniș. Is it a free delivery zone?
- **Status:** answered 2026-12-13
- **Blocks:** plan 3 (the Sibiu zone)
- **Who answers:** the user
- **Context:** the OSM relation 9846497 (Sibiu municipality, D-033) is a multipolygon of two parts: the city, and a separate part about 20 km west near 45.66 N, 23.93 E, where Păltiniș lies.
- **Answer (the user, 2026-12-13):** "no": the separate part is not a delivery zone.
- **Recorded as:** D-033

## Q-027 · How long can the message written on a cake be?
- **Status:** open
- **Blocks:** the server check of the message when an order is placed (plan 9)
- **Who answers:** the shop owner
- **Context:** D-012 makes the message free; nothing says how many characters fit on a 1.5 kg or a 4 kg cake. The cake page (plan 6) sets no limit; the database column has none.

