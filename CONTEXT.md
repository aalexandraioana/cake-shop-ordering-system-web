# CONTEXT — cake-ordering-web vocabulary

<!-- graffino-agentic:begin v1 -->
> The approved terms for this project. Use each term exactly as defined, in the part
> of speech given. Never swap in a synonym; never use a word on an _Avoid_ line.
<!-- graffino-agentic:end -->

> Terms come from the P34 brief (`catalog-de-proiecte-web.md`) and the interview with
> the shop (`INTERVIEW.md`). The Romanian term is the shop's word.

**Shop** (noun) — the real cake shop this app serves (_cofetărie_): cofetăria Doi Frați (INTERVIEW.md, Q-001).
_Avoid_: store, bakery, vendor

**Product** (noun) — an item in the catalog that a customer can order: a cake, or a box of prăjituri, tarts or eclairs from the shop's standard menu (D-010).
_Avoid_: item, article, SKU

**Option** (noun) — one choice a customer makes on a product: every product takes notes; a cake also takes a weight, a message, figurines or a special design, and a reference photo (D-010, D-012). There are no sponge, cream or colour options.
_Avoid_: variant, add-on, customization

**Order** (noun) — a customer's request for one or more configured products, for one fulfilment date and window (_comandă_).
_Avoid_: booking, request, purchase

**Customer** (noun) — the role that places and follows orders from an account (name, email, password; 16 or over); each order gives a phone number and, optionally, a recipient (D-018, D-021) (_client_).
_Avoid_: user, buyer, client (in code)

**Confectioner** (noun) — the role that produces orders from the production board (_cofetar_).
_Avoid_: baker, cook, staff

**Courier** (noun) — the role that delivers orders on a route (_curier_).
_Avoid_: driver, delivery guy

**Owner** (noun) — the role that manages the menu, sets capacity, the notice, busy, closed and no-delivery days, sends reschedule proposals and sees reports; can do everything a confectioner can (D-014) (_proprietar_).
_Avoid_: admin, manager

**Lead time** (noun) — how many days a product needs in production before its fulfilment date: every product is made the day before (D-009) (_termen de producție_).
_Avoid_: preparation time, delay

**Notice** (noun) — the minimum days between placing an order and its fulfilment date; the owner sets it, 2 days to start, 4 for a busy day (D-008).
_Avoid_: lead time, advance

**Production day** (noun) — the day an order is produced; it consumes capacity on this day, not on the fulfilment day.
_Avoid_: bake day, work day

**Fulfilment** (noun) — the delivery or pickup of an order, on a fulfilment date and in a window (_livrare / ridicare_).
_Avoid_: handover, dispatch

**Unfulfilled delivery** (noun) — a delivery the courier could not complete; the customer can pick the order up at the shop that day, or the order ends (D-017) (_nelivrată_).
_Avoid_: failed order, cancelled delivery

**Capacity unit** (noun) — the measure of production effort a product consumes, counted against a daily limit: a cake of 1.5–4 kg is 1 cake whatever its weight, a box of prăjituri, tarts, eclairs or sărățele is 1 box, and a single piece is 1 piece (D-009).
_Avoid_: slot, point, weight

**Daily capacity** (noun) — the capacity units the shop can make on one production day; by default 20 cakes, 50 boxes of prăjituri, tarts and eclairs together, 50 boxes of sărățele, and 300 single pieces in total (D-009).
_Avoid_: daily limit, quota

**Closed day** (noun) — a day the owner closes the shop, with no production or fulfilment, such as the summer break, 1 December or Christmas (_zi liberă_).
_Avoid_: blocked day, day off, holiday (unless it is one)

**Busy day** (noun) — a day the owner marks as busy, such as Christmas, Easter, 14 February, 1 or 8 March; orders for it need the busy-day notice (D-008) (_zi aglomerată_).
_Avoid_: peak day, rush day

**No-delivery day** (noun) — a day the owner marks without deliveries; pickup stays open and booked deliveries get reschedule proposals (D-008) (_fără livrări_).
_Avoid_: pickup-only day, courier day off

**Holiday capacity** (noun) — a raised daily capacity the owner sets for a busy day, up to double the default (D-009).
_Avoid_: peak mode, rush capacity

**Delivery zone** (noun) — a polygon on the map where the shop delivers: Sibiu, Șelimbăr or Cisnădie; delivery is free and every zone has the same delivery windows (D-011, D-002).
_Avoid_: area, region, sector

**Delivery window** (noun) — the time interval for delivery on a day: 12:00-15:00 Tuesday to Saturday, 10:00-13:00 Sunday, none Monday; at most 10 deliveries, and only as many as the route fits (D-011) (_fereastră de livrare_).
_Avoid_: slot, time slot, interval

**Route** (noun) — the courier's ordered list of a day's deliveries that respects windows and perishability (_traseu_).
_Avoid_: path, trip, itinerary

**Perishable product** (noun) — a product with a maximum transport time from leaving the shop to delivery: 2 hours in the car for every product (D-011).
_Avoid_: fresh product, fragile product

**Production board** (noun) — the confectioner's view of what to produce today and tomorrow (for delivery tomorrow and the day after), by deadline, with a checklist per order (_tablou de producție_).
_Avoid_: kitchen view, dashboard

**Order status** (noun) — where an order is: confirmed, in production, on the way, delivered, ready for pickup, picked up, unfulfilled, waiting for the customer, cancelled (D-020) (_stare_). An order ready for pickup that nobody collected by the next open day is shown as not collected (_neridicată_).
_Avoid_: state, phase

**Reschedule proposal** (noun) — a suggested new date or window for an order that is no longer feasible, offered instead of cancelling; the owner sends it and the customer accepts it or picks another feasible date (Q-020).
_Avoid_: rebooking, move request

**Feasible date** (noun) — a fulfilment date and window that respect the notice, closed days, lead time, daily capacity and window capacity; the only dates a customer sees.
_Avoid_: available date, free date
