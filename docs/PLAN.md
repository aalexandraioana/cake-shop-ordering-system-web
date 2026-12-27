# Work plan · P34

The order and dates of the work, approved 2026-12-10. What each requirement needs and its status
are in [REQUIREMENTS.md](REQUIREMENTS.md); this file says **when** and **in which plan**.
Each plan is one branch and one PR, and gets its own `/plan` before its `/build`.

## Dates
| Date | What |
|---|---|
| 2026-12-13, 23:59 | Course checkpoint: CI green, live, database schema, decisions, interview |
| by 2026-12-20 | Demo on the live site with the owner; the feedback goes in `INTERVIEW.md` |
| **2026-12-23** | Target: the app done (soft; if it slips, it slips) |
| 2027-01-07 | The evaluator prompt on the repo, then fixes |
| 2027-01-07 – 10 | Handover: `SUBMISSION.md`, test accounts, video |
| 2027-01-11 – 21 | Presentation |

## Plans
S is about half a day, M about a day. `‖` marks plans that can run in parallel.

| # | Day | Plan | Size | Requirements | Needs first | Status |
|---|---|---|---|---|---|---|
| 1 | Thu 10 – Fri 11 | **Data model:** migrations for all tables, CHECK constraints, the schema diagram in `ARCHITECTURE.md`, seeds for the categories and settings | M | CR-03 | — | merged |
| 2 | Fri 11 – Sat 12 | **Capacity core:** capacity, feasibility and price on the server; the locked transaction; at least 6 tests, including two simultaneous orders | M | W-01, W-02, T-03, T-04, DOD-02 | 1 | merged |
| 3 | ‖ with 2 | **Zones:** the OpenStreetMap boundaries of Sibiu, Șelimbăr and Cisnădie, committed; point in polygon with tests | S | M-05, T-01 | 1 | merged |
| 4 | Sun 13 | **Router and app shell:** navigation per role | S | CR-15 | question 1 | merged |
| 5 | ‖ with 4 | **Sign-up:** `POST /api/register` (a change to C-002), the sign-up page, the link from login | S | CR-05, CR-06 | 4 | merged |
| 6 | Mon 14 | **Catalog and product pages:** cake and box pages; the basket kept in the browser | M | M-01 | 1, 4 | merged |
| 7 | Tue 15 | **Owner's menu and prices:** mock first; the owner enters the real menu (Q-017) | M | M-01 | 6 | merged |
| 8 | ‖ with 7 | **Address check:** geocoding with a cache, one request a second | S | T-01 | 3 | merged |
| 9a | Wed 16 | **Placing an order, the server:** preview (estimate and feasible dates), placing an order with the address check, at most 10 deliveries per window, private photos | M | M-02, T-04, W-03 | 2, 6, 8 | merged |
| 9b | Sun 20 | **Basket and editing a cake:** the API client for the preview, the address check and placing an order; changing and removing a line, the one-time id; editing a cake from the order (`?linie=`) | M | M-01 | 9a | merged |
| 9c | Mon 21 | **Checkout, choosing:** the lines with their estimate, changing the boxes, delivery or pickup, the calendar, the address check, phone and recipient; 13 of the mock's states | M | M-01, M-02 | 9b | merged |
| 9d | Tue 22 | **Checkout, sending:** the photos shrunk and sent with the order, the one-time id, a day that filled up, field errors, no answer, the confirmation; the other 7 states | M | M-01, M-02 | 9c | merged |
| 10 | Thu 17 | **Emails:** mail setup; the confirmation email from the queue | S | M-07 | 9a, question 2 | merged (#43) |
| 10b | after 10 | **Confirm the email:** a 24-hour link at sign-up, sent again; ordering needs a confirmed address (Q-029) | M | CR-05, M-07 | 10 | merged (#44) |
| 11a | ‖ with 10 | **"Comenzile mele":** mock first; the list and cancelling | M | M-02 | 9d | merged |
| 11b | after 11a | **Change an order:** in the checkout, checked again on the server | M | M-02 | 11a | merged |
| 12 | Fri 18 | **Owner calendar:** notice, busy, closed and no-delivery days, capacity per day | M | M-03 | 2 | approved 2026-12-27; mock redrawn, to confirm |
| 13 | ‖ with 12 | **Production board:** today and tomorrow, the checklist, pickups (mock change) | M | M-04 | 9a, question 4 | merged |
| 14 | Sat 19 | **Scheduled statuses:** "în producție" in the morning, "gata de ridicare", with their emails; an uncollected order one more open day, then "Neridicată"; photos deleted after 30 days (D-028) | M | M-07 | 10, 13, question 5 | merged (#48) |
| 15 | Sun 20 – Mon 21 | **Route planner:** nearest neighbour + 2-opt, windows, 2 hours in the car; the route checked when an order is placed | M | T-02, W-03, W-04, DOD-03 | 9a, question 5 | merged (#45) |
| 16 | Tue 22 | **Courier app:** the route, map, Navighează, Sună, photo, problem, the "pe drum" email | M | M-06, DOD-04 | 15, questions 1 and 7 | merged (#46, #47) |
| 17 | ‖ with 15 | **Reschedule proposals:** capacity lowered, day closed, no-delivery day, courier ill; accept or decline | M | W-05, W-06 | 11b, 12, question 3 | TODO |
| 18 | Wed 23 | **Reports:** mock first; orders per product, load per day, deliveries on time | S | M-08 | 13, 16 | TODO |
| 19 | ‖ with 18 | **Handover data and docs:** the `ORDERS.md` import, the 8 March simulation command, `docs/API.md`, the security checklist | M | DOD-01, DOD-05, H-02, CR-02 | Q-018, question 6 | TODO |
| 20a | Mon 21 | **Shared daily limits and sărățele:** 50 boxes for prăjituri, tarts and eclairs together; sărățele with their own 50 | S | W-01, M-01 | 13 | merged (#39) |
| 20b | after 20a | **Single pieces:** mock first; a price per piece, 300 pieces a day in total | M | M-01, W-01 | 20a | merged (#40) |
| 20c | after 20b | **An exact total for an order of pieces only (Q-028):** mock first; checkout, the confirmed order, "Comenzile mele" | S | M-01 | 20b | merged (#41) |

Mocks still to draw and approve: reports (18).

## Questions that unblock plans
| # | Question | Unblocks | Answer |
|---|---|---|---|
| 1 | Add `react-router` (screens, links from emails, the back button) and `leaflet` (the courier map in the approved mock)? | 4, 16 | both added (2026-12-10) |
| 2 | Which service sends the emails on the live site? | 10 | an email-sending service, Brevo (2026-12-10) |
| 3 | When a day's capacity is lowered, which orders move? | 17 | the ones placed last; each customer gets the nearest possible date (2026-12-10) |
| 4 | Who marks an order "picked up", and where? | 13 | the owner, from "Comenzi ridicate astăzi" on the production board (2026-12-10) |
| 5 | The shop's address, how far ahead a customer can order, the speed in town and minutes per stop, the time of the morning email | 9, 14, 15 | Strada Octav Doicescu nr. 2, Cisnădie; 60 days; 25 km/h and 5 minutes per stop; 10:00 (2026-12-10) |
| 6 | How is 8 March simulated, and with how many orders? | 19 | a command creates simulated orders for Sunday 7 March 2027, marked and removable; the owner works through them in the app (2026-12-10). 40 orders against a capacity of 25, as in the brief |
| 7 | How long are reference and delivery photos kept? | 16 | 30 days after the order is fulfilled, then deleted automatically (2026-12-10) |

Recorded as D-022 to D-028 (questions 1 to 7, in order).

## Risks
- The shop's data: the real menu (Q-017) and a real week of orders (Q-018). Until then the catalog stays empty and nothing is invented.
- The 8 March simulation needs a second meeting with the owner; the week before Christmas is the shop's busiest, so it may fall in early January.
- Reviews: every plan needs an approval and a merge; approving in batches keeps the pace.

## If time runs short
Cut in this order: the courier map (keep the ordered list), then simplify the reports to plain tables.
The Definition of Done items are never cut.
