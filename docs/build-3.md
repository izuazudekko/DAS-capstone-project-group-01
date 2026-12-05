# Build 3: Architecture, State Machine & Server Skeleton

*Week 6 — building on the finished state of Build 2.*

## What This Build Delivers

- **Architecture documentation (`docs/architecture.md`)**: Mermaid diagrams for the layered architecture (with strict one-sentence responsibilities per layer), the data model (`USER`, `WORKSHOP`, `PASS_TIER`, `RESERVATION` in kobo), and the reservation lifecycle state machine.
- **Explicit reservation state machine (`src/domain/reservationStateMachine.js`)**: data-driven states (`pending`, `paid`, `cancelled`, `refunded`, `checked_in`), `canTransition`, and `assertTransition` throwing `DomainError` (`INVALID_TRANSITION`) on illegal moves.
- **Zero-dependency `node:http` router and server (`src/http/router.js`, `src/http/app.js`, `src/config.js`, `src/server.js`)**:
  - `GET /health` → `200` `{"status":"ok"}`
  - Unknown `/api/*` routes → `404` `{"error":{"code":"NOT_FOUND","message":"..."}}`
  - Malformed JSON bodies → `400` `{"error":{"code":"VALIDATION","message":"..."}}`
  - Consistent error envelope `{"error":{"code","message"}}` with zero stack traces leaked to clients
  - Safe static asset serving from `public/` blocking path-traversal attempts
- **Automated tests (`test/`)**: covering every allowed and illegal reservation transition, `:param` routing, and real HTTP requests against `/health`, `/api/*`, malformed JSON, internal errors, and static path traversal.

## Done When

- [architecture.md](architecture.md) contains diagrams of the layered architecture, data model, and reservation states.
- `npm test` verifies all allowed and illegal state transitions (including trying to pay or check in a cancelled reservation), router matching, and real HTTP `/health` checks.
- `npm start` starts the server on `PORT` (default `3000`) and `GET /health` responds with `{"status":"ok"}`.
- Your `build-3` branch pull request is reviewed and merged into `main`, with `docs/ai-log.md` updated.
