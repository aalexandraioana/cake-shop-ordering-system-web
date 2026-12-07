# Patterns — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Screens copy their approved mock; app and mocks share one stylesheet · candidate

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

