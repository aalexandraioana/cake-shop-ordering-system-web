# Open questions · Products, prices, capacity and the calendar

> Entries for OPEN-QUESTIONS.md (the index there lists them all). Same rules as that file.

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

## Q-008 · Which holidays block or raise capacity, and by how much?
- **Status:** answered 2026-12-07
- **Blocks:** holiday capacity, the 8 March simulation
- **Who answers:** the shop owner (interview)
- **From the interview (2026-12-06, INTERVIEW.md):** Q12: busiest are "Craciun, Valentine's Day, 1 martie, 8 martie, perioadele de nunti, botezuri si petrecerile de sfarsit de an ale firmelor"; "s-ar putea sa fie nevoie de o marja mai mare de standardul de 2-3 zile". Q13: "Poate ore in plus, dar in principal incercam sa ne pregatim din timp"; no reduced menu. Q14 (blocked): "Zilele de concediu, de obicei candva pe timpul verii, plus anumite sarbatori legale, cum ar fi 1 decembrie si de Craciun".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** closed days: "depends on the year, generally a one or two week break in the summer, also generally during winter holidays and easter"; busy days: "maybe the capacity can be doubled by preparing efficiently and anticipating increasing volumes"; notice before them: "maybe a bit more ahead, 3-4 days".
- **Answer:** the owner blocks dates in the app each year; on busy days the owner raises capacity, up to double; orders for busy days need 4 days' notice (the high end, to protect capacity).
- **Follow-up (the user, 2026-12-10):** Easter: "the same principles apply. like for Christmas, 8th of march etc". Easter is a busy day like the others (4 days' notice, capacity up to double, D-008, D-009); like Christmas, any day the shop closes around it is a closed day the owner sets each year (D-009).
- **Recorded as:** D-008, D-009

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

## Q-017 · Which products go on the site, and can we get the menu with photos and prices?
- **Status:** investigating
- **Blocks:** the catalog, seed data, the catalog mock's content
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q5: "prajituri, tarte, eclere, dar si torturi si candy bar-uri"; "as adauga doar comenzi de produse rulate zilnic, nu comenzi pentru evenimente mari". Q6 (cake options): size from 1.5 kg, "Se poate adauga si un mesaj personalizat, eventual diverse figurine pentru copii".
- **Interview detail (2026-12-06, relayed by the user 2026-12-07):** "only standard products, for candy bars and cakes for big events -> in-person/by phone ordering"; options: "cannot be chosen, maybe only a text box for observations, the recipes are standard".
- **Interview detail 2 (2026-12-06, relayed by the user 2026-12-07):** a customer may upload a reference photo: "yes".
- **The menu (MENU.md, added by the user 2026-12-21, from the shop's printed menu):** 18 products with ingredients, weights and prices. Ten fit the site as it is and are on sale since 2026-12-21, on the user's request: the eight cakes (14.90 lei/100 g), Prăjituri de casă (13.90 lei/100 g, box of 1000 g) and Platou minitarte cu fructe (13.90 lei/100 g, box of 500 g, in tarts). The menu gives both box weights as approximate.
- **Answers on the other eight (the user, 2026-12-21):**
  - Platou eclere: 12 lei is for 100 g (box of 750 g). Platou asortat: in prăjituri, counted in its capacity (box of 1000 g). Both fit the site as it is.
  - Mini pavlova, Choux à la crème, Mini amandine, Cannoli sicilian and Cake pops: "single pieces, they do not come in a box".
  - Sărățele: "their own category, also rectifying the price: 16 lei/100g" (MENU.md has 17.2 lei/100 g).
- **More answers (the user, 2026-12-21):** single pieces have their own daily limit, counted in pieces for all of them together, and no smallest number to order; Cannoli sicilian is four products, one per filling; sărățele: 50 boxes a day, like the other box categories.
- **Numbers (the user, 2026-12-21):** single pieces: "approximately 300 of each" a day; the "(W)" after the price of Cake pops can be ignored; 50 boxes of sărățele a day is realistic.
- **The daily limits, made clear (the user, 2026-12-21; replaces "300 of each"):** "shared cake limit max 20, platouri(boxes) - 50 boxes total, shared pool, saratele - 50 boxes and single pieces 300 pieces total, one shared pool". D-009 still says 50 boxes each of prăjituri, tarts and eclairs, and so does the code; changing it is a proposal in the plan.
- **Still needed:** photos of the products.
- **Partial answer (the user, 2026-12-13):** "for the boxes, the price is per 100 grams": a box of prăjituri, tarts or eclairs is priced per 100 g, like a cake. Recorded as D-032.
- **Answer:** the site sells standard products only; no flavour or sponge options; every product has a notes field; a cake adds weight, message, figurines and an optional reference photo.
- **Recorded as:** D-010 (scope), D-032 (boxes); single pieces and the sărățele category need a decision and a plan

## Q-018 · Can the shop give a real week of orders from its notebook, anonymized, for ORDERS.md?
- **Status:** open
- **Blocks:** ORDERS.md, the live data the Definition of Done asks for, the route test on real addresses
- **Who answers:** the shop owner
- **From the interview (2026-12-06, INTERVIEW.md):** Q2: orders are written "Intr-o agenda".
- **Follow-up (2026-12-07, the user):** "this is to be settled later".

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

## Q-027 · How long can the message written on a cake be?
- **Status:** open
- **Blocks:** the server check of the message when an order is placed (plan 9)
- **Who answers:** the shop owner
- **Context:** D-012 makes the message free; nothing says how many characters fit on a 1.5 kg or a 4 kg cake. The cake page (plan 6) sets no limit; the database column has none.
- **Until then (the user, 2026-12-16):** "100 characters", as a technical limit; the shop's own limit is still to be asked.

## Q-028 · When an order holds only single pieces, should the checkout and "Comenzile mele" show an exact total?
- **Status:** answered 2026-12-22
- **Blocks:** the wording of the checkout's total, its note and the placed-order notes, and the "≈" in "Comenzile mele", for an order of pieces only
- **Who answers:** the user
- **Context:** the piece page shows an exact "Total" (D-012, plan 20b). After it, the checkout still says "Total estimat ≈" and "Prețul final se stabilește după greutatea reală a tortului", and "Comenzile mele" shows "≈", whatever the order holds. With only pieces nothing is weighed, so the price cannot vary. Neither plan 20b nor the mock covers an order of pieces only. Raised by the review of PR #40 (2026-12-22).
- **Answer (the user, 2026-12-22, "agreed" to the proposed answer):** when every line is a piece, show "Total" without "≈" and leave out the sentence about the cake's weight; an order with a cake or a box stays as it is.
- **Recorded as:** D-012 (a piece's price is exact); not built yet: the checkout mock needs a state for an order of pieces only first.
