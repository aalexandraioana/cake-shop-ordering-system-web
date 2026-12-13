# Patterns — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Screens copy their approved mock; app and mocks share one stylesheet · candidate
- PATTERN-002 · Every build updates its rows in docs/REQUIREMENTS.md · candidate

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


## PATTERN-002 · Every build updates its rows in docs/REQUIREMENTS.md
- **Status:** candidate
- **Date:** 2026-12-10
- **Rule:** A change that builds or tests a requirement updates that requirement's row in docs/REQUIREMENTS.md in the same branch: status, code (file:line), test name, live proof.
- **How:** Mark a row OK only with a test name and a file:line that exist; otherwise PARTIAL, saying what is missing. A requirement about a document or the repo names its check (CI job, script or command) as the test. Never mark OK a row whose code is not wired to a route and a screen.
- **Example:** docs/REQUIREMENTS.md rows M-08, CR-05
- **Why:** The guide asks for a traceability matrix kept current; the file is also the task list, so a stale row hides remaining work.
- **Evidence:** docs/REQUIREMENTS.md, updated-work-guide.md section D
- **Source:** agent · confidence medium
- **Confirmed:** 2026-12-13
