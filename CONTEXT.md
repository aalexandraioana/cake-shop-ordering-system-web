# CONTEXT — cake-ordering-web vocabulary

<!-- graffino-agentic:begin v1 -->
> The approved terms for this project. Use each term exactly as defined, in the part
> of speech given. Never swap in a synonym; never use a word on an _Avoid_ line.
<!-- graffino-agentic:end -->

> Terms come from the P34 brief (`catalog-de-proiecte-web.md`). The interview with
> the shop may rename them; then update this file. The Romanian term is the shop's word.

**Shop** (noun) — the real cake shop this app serves (_cofetărie_). Which one: Q-001.
_Avoid_: store, bakery, vendor

**Product** (noun) — an item in the catalog that a customer can order, such as a cake.
_Avoid_: item, article, SKU

**Option** (noun) — one configurable choice on a product: size, sponge, cream, message, colors.
_Avoid_: variant, add-on, customization

**Order** (noun) — a customer's request for one or more configured products, for one fulfilment date and window (_comandă_).
_Avoid_: booking, request, purchase

**Customer** (noun) — the role that places and follows orders (_client_).
_Avoid_: user, buyer, client (in code)

**Confectioner** (noun) — the role that produces orders from the production board (_cofetar_).
_Avoid_: baker, cook, staff

**Courier** (noun) — the role that delivers orders on a route (_curier_).
_Avoid_: driver, delivery guy

**Owner** (noun) — the role that sets capacity, zones and holidays and sees reports (_proprietar_).
_Avoid_: admin, manager

**Lead time** (noun) — how many days a product needs in production before its fulfilment date (_termen de producție_).
_Avoid_: preparation time, delay

**Production day** (noun) — the day an order is produced; it consumes capacity on this day, not on the fulfilment day.
_Avoid_: bake day, work day

**Fulfilment** (noun) — the delivery or pickup of an order, on a fulfilment date and in a window (_livrare / ridicare_).
_Avoid_: handover, dispatch

**Capacity unit** (noun) — the measure of production effort a product consumes (for example a large cake = 2 units). Values: Q-005.
_Avoid_: slot, point, weight

**Daily capacity** (noun) — the capacity units a category can produce on one production day.
_Avoid_: daily limit, quota

**Blocked day** (noun) — a day with no production or fulfilment.
_Avoid_: closed day, holiday (unless it is one)

**Holiday capacity** (noun) — a raised daily capacity the owner sets for a holiday such as 8 March.
_Avoid_: peak mode, rush capacity

**Delivery zone** (noun) — a polygon on the map with a fee and its own delivery windows.
_Avoid_: area, region, sector

**Delivery window** (noun) — a time interval for delivery in one zone, with a maximum number of deliveries (_fereastră de livrare_).
_Avoid_: slot, time slot, interval

**Route** (noun) — the courier's ordered list of a day's deliveries that respects windows and perishability (_traseu_).
_Avoid_: path, trip, itinerary

**Perishable product** (noun) — a product with a maximum transport time from pickup at the shop to delivery.
_Avoid_: fresh product, fragile product

**Production board** (noun) — the confectioner's view of what to produce today and tomorrow, by deadline, with a checklist per order (_tablou de producție_).
_Avoid_: kitchen view, dashboard

**Reschedule proposal** (noun) — a suggested new date or window for an order that is no longer feasible, offered instead of cancelling.
_Avoid_: rebooking, move request

**Feasible date** (noun) — a fulfilment date and window that respect lead time, daily capacity and window capacity; the only dates a customer sees.
_Avoid_: available date, free date
