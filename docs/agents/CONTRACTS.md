# Contracts — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · GET /api/health — liveness and database check · provided

---

## Provided
<!-- The app's HTTP API: one C- entry per area, with a link to its docs (OpenAPI or API.md) once they exist. -->

### C-001 · GET /api/health — liveness and database check
- **Status:** approved
- **Interface:** HTTP `GET /api/health`, no auth
- **Consumers:** `scripts/smoke.sh` (plan 5), uptime checks
- **Shape:** 200 `{"status":"ok","db":"ok"}` when the database answers a query; 503 `{"status":"error","db":"down"}` when it does not. No other fields.
- **Rules:** never requires auth; never returns error details (they go to the log).
- **Evidence:** backend/app/Http/Controllers/HealthController.php:18, backend/routes/api.php:7, backend/tests/Feature/HealthTest.php
- **Source:** user (plan 1 approved 2026-12-05) · confidence high
- **Confirmed:** 2026-12-05

## Consumed

## External
<!-- Geocoding / map, distance source, notifications: add when chosen (Q-009, Q-010). -->
