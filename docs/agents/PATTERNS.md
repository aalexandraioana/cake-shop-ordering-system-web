# Patterns — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Screens copy their approved mock; app and mocks share one stylesheet · candidate
- PATTERN-002 · Every build updates its rows in docs/REQUIREMENTS.md · candidate
- PATTERN-003 · Lock the production day's calendar_days row before changing its load or capacity · candidate
- PATTERN-004 · Concurrency test with two child PHP processes held at a lock barrier · candidate
- PATTERN-005 · Outside reference data is committed with its provenance and seeded idempotently from the file · candidate
- PATTERN-006 · A screen enters the app through the route table · candidate
- PATTERN-007 · Screenshots of screens without real data answer the API in the browser with labelled samples · candidate
- PATTERN-008 · An email about a record is queued by the service after the commit, with only the record's id · candidate

---

## PATTERN-001 · Screens copy their approved mock; app and mocks share one stylesheet
- **Status:** candidate
- **Date:** 2026-12-07
- **Rule:** A screen is built from its approved mock in docs/design/mocks/, and the app and the mocks share one stylesheet.
- **How:** Copy the mock's markup classes into the component and its `<style>` block into `<Page>.css` next to it. Shared styles stay in frontend/src/styles/ (tokens.css, base.css); the mocks import those files through mock.css. Set staggered animation delays in CSS (`--d` per selector), never in inline style attributes, so the CSP never has to allow inline styles. Decorative script words and line art are aria-hidden; each screen keeps one h1.
- **Example:** frontend/src/pages/Login.tsx with Login.css, from docs/design/mocks/DS-cake-login.html
- **Why:** The mock is the approved design; copying it keeps the build faithful and the review cheap.
- **Evidence:** frontend/src/pages/Login.tsx, frontend/src/pages/Login.css, docs/design/mocks/mock.css
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-14


## PATTERN-002 · Every build updates its rows in docs/REQUIREMENTS.md
- **Status:** candidate
- **Date:** 2026-12-10
- **Rule:** A change that builds or tests a requirement updates that requirement's row in docs/REQUIREMENTS.md in the same branch: status, code (file:line), test name, live proof.
- **How:** Mark a row OK only with a test name and a file:line that exist; otherwise PARTIAL, saying what is missing. A requirement about a document or the repo names its check (CI job, script or command) as the test. Never mark OK a row whose code is not wired to a route and a screen.
- **Example:** docs/REQUIREMENTS.md rows M-08, CR-05
- **Why:** The guide asks for a traceability matrix kept current; the file is also the task list, so a stale row hides remaining work.
- **Evidence:** docs/REQUIREMENTS.md, updated-work-guide.md section D
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-14


## PATTERN-003 · Lock the production day's calendar_days row before changing its load or capacity
- **Status:** candidate
- **Date:** 2026-12-13
- **Rule:** Every write that changes a production day's load or capacity (placing, changing or moving an order, setting a day's capacity, closing a day or stopping its deliveries) first locks that day's `calendar_days` row, then reads the load, checks, and writes in the same transaction.
- **How:** Inside `DB::transaction`: `insertOrIgnore` the row for the production date (a day with no orders has none), then `where('date', …)->lockForUpdate()->first()`, then read the units and check (`Feasibility::check`), then write. A write that touches two days (moving an order) locks both, earlier date first, so two such writes cannot deadlock. Closing a day or stopping its deliveries locks the day before it too: an order for that day only holds its production day. Pricing and anything that does not depend on the day's load runs before the transaction, to keep the lock short.
- **Example:** backend/app/Services/PlaceOrder.php (place)
- **Why:** Two orders for the last unit must not both pass the check (T-03). Locking one row per day serialises only the writes for that day; a table lock or SERIALIZABLE would block or retry every other day too.
- **Evidence:** backend/app/Services/PlaceOrder.php, backend/app/Services/ChangeCalendar.php, backend/tests/Feature/SimultaneousOrdersTest.php; D-009, D-034
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-27


## PATTERN-004 · Concurrency test with two child PHP processes held at a lock barrier
- **Status:** candidate
- **Date:** 2026-12-13
- **Rule:** A test that proves two simultaneous writes cannot both pass runs them in two real PHP processes that wait at the same row lock, held by the test, and releases them together.
- **How:** No RefreshDatabase (the children must see committed rows): `migrate`, then `TRUNCATE … RESTART IDENTITY CASCADE` in setUp and tearDown. Commit the setup. Open a transaction on the test connection and `SELECT … FOR UPDATE` the row the code locks. Start two children with `proc_open` running a script in `backend/tests/Support/` that boots Laravel, refuses to run unless the database is `app_test`, calls the service and prints one JSON line. Poll `pg_stat_activity` (after `pg_stat_clear_snapshot()`, since a transaction keeps one snapshot of it) until both wait on a `Lock`, with a 10 s timeout; commit; read the children's output with a timeout; assert exactly one success and the database total. tearDown rolls back and terminates the children whatever happened.
- **Example:** backend/tests/Feature/SimultaneousOrdersTest.php with backend/tests/Support/place-order.php
- **Why:** Two requests in one PHP process share one connection, so they cannot race; only separate connections show that the lock really serialises them. The barrier makes the race happen every run instead of by chance.
- **Evidence:** backend/tests/Feature/SimultaneousOrdersTest.php
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-16


## PATTERN-005 · Outside reference data is committed with its provenance and seeded idempotently from the file
- **Status:** candidate
- **Date:** 2026-12-13
- **Rule:** Data taken from an outside source is committed as the raw file under backend/database/data/, with a README giving its provenance, and a seeder loads it from that file in a way that is safe to re-run.
- **How:** Save the response as received (no hand edits, no simplification). The README names the exact URL, the IDs asked for, the download date, the licence and its notice, the sha256, and how to refresh. The seeder throws a clear exception when the file or a required field is missing, and uses updateOrCreate on a natural key so every run leaves the table matching the file. Credit the source in README.md when the licence asks for it.
- **Example:** backend/database/data/delivery-zones.geojson with backend/database/data/README.md, read by backend/database/seeders/DeliveryZonesSeeder.php
- **Why:** The deploy seeds on every run (D-006); the data must be reproducible and its licence (ODbL for OpenStreetMap) honoured, and no request to the outside service happens at deploy or in tests.
- **Evidence:** backend/database/data/README.md, backend/tests/Feature/DeliveryZonesSeederTest.php
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-16


## PATTERN-006 · A screen enters the app through the route table
- **Status:** candidate
- **Date:** 2026-12-14
- **Rule:** Every screen has one entry in `frontend/src/routes.ts` (its fixed Romanian path from D-035, the roles that may open it, its title key, whether it is in the nav). A plan that builds a screen adds that entry and the screen for its path in `App.tsx` (`screensFor`); it never adds a second path or a role check of its own. The `Placeholder` page for screens to come goes with plan 18, the last one (D-035).
- **How:** The roles in the table decide the nav, the start pages and the guard together: a guest is sent to `/autentificare` and returned after login, any other role to its own start page. The server still checks the role on every API call (C-002); the table only decides what the browser shows. A new path is a change to D-035.
- **Example:** frontend/src/routes.ts, frontend/src/App.tsx (the `ROUTES.map` with `guard`)
- **Why:** One table keeps the header links, the redirects and the email links in step; a screen built later cannot forget the guard or the nav.
- **Evidence:** frontend/src/routes.ts, frontend/src/App.test.tsx
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-30

## PATTERN-007 · Screenshots of screens without real data answer the API in the browser with labelled samples
- **Status:** candidate
- **Date:** 2026-12-14
- **Rule:** When a screen needs data the shop has not given yet, or states that would create records or hit a rate limit, the screenshot script answers those API calls in the browser with `page.route`, using the contract's exact shapes; sample texts say they are samples ("de probă"). Nothing is seeded into a database and nothing reaches the live site.
- **How:** In `scripts/screenshots.js`, a helper per screen calls `p.route('**/api/<path>', (r) => r.fulfill({ json }))` before `p.goto`; computed values (an estimate) follow the server's rule so the numbers are plausible. Elements that appear on scroll are brought in with `scrollThrough(p)` before the full-page shot.
- **Example:** `scripts/screenshots.js` (`sampleApi` for DS-cake-catalog, DS-cake-order, DS-cake-box; the sign-up error states)
- **Why:** AGENTS.md forbids inventing products or orders in the app's data (Q-017); answering in the browser keeps the samples out of every database while still showing the screen as designed.
- **Evidence:** scripts/screenshots.js, docs/design/screens/DS-cake-catalog.light.png
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-20
## PATTERN-008 · An email about a record is queued by the service after the commit, with only the record's id
- **Status:** candidate
- **Date:** 2026-12-22
- **Rule:** A service that saves something a customer must hear about queues a Mailable after its transaction, only when something was really saved (a new row, a changed one, a status that moved now), never for a repeated or refused request. The Mailable implements `ShouldQueue`, uses `SerializesModels` and `afterCommit()`, takes the model and a kind, and reads the recipient and every fact again when the worker sends it, so the job holds no personal data.
- **How:** `Mail::queue(new OrderEmail($order, 'kind'))` after `DB::transaction(...)`; the recipient goes in `envelope(to: ...)`, not `Mail::to()`; a test serialises the Mailable and checks no phone, message or email is in it. Tests that count a request's queries use `Mail::fake()`, since the test queue runs jobs at once.
- **Example:** `backend/app/Mail/OrderEmail.php`; `PlaceOrder::place`, `ChangeOrder::change`, `CancelOrder::cancel`
- **Why:** The worker sends after the answer, so a slow mail server never holds an order; a job without data keeps addresses and phones out of the jobs table and failed_jobs.
- **Evidence:** backend/tests/Feature/OrderEmailsTest.php (plan 10)
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-23

