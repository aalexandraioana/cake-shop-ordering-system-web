# Open questions · Delivery: zones, windows and the courier

> Entries for OPEN-QUESTIONS.md (the index there lists them all). Same rules as that file.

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

## Q-016 · Who delivers today, and who would use the courier and confectioner screens?
- **Status:** answered 2026-12-07
- **Blocks:** the courier app, the roles, the route
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q17: "Clientul ar trebui sa o vada si un administrator care sa poata gestiona si meniul care se schimba ocazional". The brief requires the confectioner and courier roles too.
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** delivery: "someone from the shop"; production list: "the confectioners".
- **Answer:** a shop employee delivers and uses the courier screens; the confectioners use the production list.
- **Recorded as:** D-011, D-014

## Q-019 · What happens after the courier reports a problem (the customer doesn't answer)?
- **Status:** answered 2026-12-08
- **Blocks:** the courier's problem flow, the customer's and owner's notices, rescheduling
- **Who answers:** the shop owner
- **Context:** the brief asks for reporting problems ("nu răspunde") but not what follows: wait and retry at the end of the route, return the order to the shop, call the owner. The courier mock (DS-cake-courier) only records the problem until this is answered.
- **Answer (the user, 2026-12-08):** "the delivery is marked as unfulfilled and then the customer receives a notification about this". The notification goes by email (D-013).
- **Follow-up (the user, 2026-12-08):** what the customer can do next: "the customer can come and pick it up in the same day or else the order just ends"; is the owner told: "no".
- **Recorded as:** D-017

## Q-023 · When the person who delivers is ill, what happens to that day's deliveries?
- **Status:** answered 2026-12-27
- **Blocks:** the twist's "un curier se îmbolnăvește" case: which orders stay feasible, the reschedule proposals, the owner calendar
- **Who answers:** the shop owner
- **Context:** the brief asks the app to recalculate and propose reschedules when a courier is ill. The shop has no courier of its own: "Cineva de la cofetărie" delivers (INTERVIEW.md Q28). Not known: whether someone else delivers that day, the deliveries become pickups at the shop, or the orders move to another day (Q-020: the owner sends the proposals, the customer accepts).
- **Answer (the user, 2026-12-27):** "pickup": the owner marks the day without deliveries. The deliveries already being made (today's and tomorrow's) become pickups at the shop the same day, with an email; the later ones get a reschedule proposal (Q-020). If someone else delivers, nothing changes in the app.
- **Recorded as:** D-024, D-013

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

## Q-030 · Can a few far-apart deliveries keep a day from others, and should anything limit it?
- **Status:** open
- **Blocks:** nothing built; a possible limit on deliveries per customer per day, or the owner seeing such days
- **Who answers:** the user
- **Context:** since plan 15 a delivery is refused as `window_full` when the day's route would not reach every stop within 2 hours (D-011). The security review of PR #45: two or three real orders at opposite edges of the zones (the far side of Sibiu and of Cisnădie) can fill the route, so other addresses are refused that day; before, it took the 10 places. It needs a confirmed account and real orders, and they can be cancelled until the deadline. Not decided: whether to cap one customer's active deliveries per day, let the owner see or flag such days, or leave it.

## Q-031 · How does the courier undo a "Livrat" or "Problemă" tapped by mistake?
- **Status:** open
- **Blocks:** nothing built; plan 16 has no undo (C-009 answers 409 `done`)
- **Who answers:** the user
- **Context:** on the courier screen (DS-cake-courier) a stop is marked delivered with a photo, or unfulfilled with a problem, which emails the customer (D-017). A wrong tap cannot be taken back. The user (2026-12-22, plan 16): "no undo for this plan, leave it for later". Not decided: who may undo (the courier, the owner), until when, and what the customer is told.
