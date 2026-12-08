# AI Collaboration Log

Record every significant prompt used during each Build, what was generated, what you verified or found wrong, and what you changed.

---

## Build 1 — Domain Core in the Terminal

### Entry 1: Initial Domain Core Scaffolding

- **What I asked**:
  Build the Build 1 terminal domain core in plain JavaScript (ES modules, zero dependencies) for an original domain (**CraftLab: Workshop & Studio Seat Booking**), covering `DomainError`, `node:crypto` IDs and read-aloud reference codes, an `O(1)` singly-linked-list `WaitlistQueue` with private fields, pure inventory/booking/cancellation/waitlist rules, a terminal demo script, and an `Array.find` vs `Map.get` benchmark.
- **What came back**:
  - `package.json` (`"type": "module"`, `"demo"`, `"benchmark"` scripts)
  - `src/domain/errors.js` (`DomainError`, `ERROR_CODES`)
  - `src/domain/ids.js` (`newId`, `newReference` using `node:crypto`)
  - `src/domain/waitlistQueue.js` (`WaitlistQueue` with `#head`, `#tail`, `#size`)
  - `src/domain/inventory.js` (`createStore`, `createWorkshop`, `addTier`, `bookSeats`, `cancelReservation`, `findReservationByReference`, `joinWaitlist`, `peekWaitlist`, `dequeueWaitlist`)
  - `scripts/demo.js` and `scripts/benchmark-lookup.js`
  - `README.md`, `docs/build-1.md`, `docs/milestones.md`, `docs/user-stories.md`
- **What was wrong / what I checked**:
  *(Fill in after reviewing each file, running `npm run demo` and `npm run benchmark`, testing edge cases such as decimal kobo or double cancellation, and verifying your local Node version.)*
- **What I changed**:
  *(Document any edits, refactors, or fixes you made before opening the `build-1` pull request.)*

---

## Build 2 — Search, Sorting, User Stories & Automated Tests

### Entry 2: Naira/Kobo Migration, Publishing Lifecycle, Stable Merge Sort & `node:test` Suite

- **What I asked**:
  Update Build 2 for the CraftLab studio workshop domain in Naira (`₦`) / kobo while keeping all Build 1 functionality intact: add `INVALID_STATE` error code, draft/publish workshop lifecycle (`publishWorkshop`, `unpublishWorkshop`, `listWorkshopSummaries`), `src/domain/sorting.js` (`mergeSort`), `src/domain/workshopSearch.js` (`filterWorkshops`, `sortWorkshops`, `searchWorkshops`), original user stories (`S02`–`S08`, `S16`), and automated `node:test` tests covering every acceptance criterion.
- **What came back**:
  - Updated `src/domain/errors.js` (`INVALID_STATE`) and `src/domain/inventory.js` (whole-kobo fields, `sold` count, draft/publish lifecycle, `listWorkshopSummaries`)
  - `src/domain/sorting.js` (pure stable `O(n log n)` `mergeSort`)
  - `src/domain/workshopSearch.js` (`filterWorkshops`, `sortWorkshops`, `searchWorkshops`)
  - Updated `scripts/demo.js` (Naira formatting) and `scripts/demo-search.js`
  - Updated `docs/user-stories.md`, `docs/build-2.md`, `README.md`, and `test/*.test.js`
- **What was wrong / what I checked**:
  *(Fill in after running `npm test`, `npm run demo`, `npm run demo:search`, and `npm run benchmark` in VS Code and reviewing every test case.)*
- **What I changed**:
  *(Document any edits or refinements you made before opening the `build-2` pull request.)*

## Build 4 — Working REST API

### Entry 1: API integration and Build 4 acceptance

- **What I asked**:
  Complete the Build 4 in-memory API, use `x-user-id` instead of later-build authentication, provide curl examples for every required endpoint, and prove the flows with real-server `node:test` API coverage.
- **What came back**:
  - Connected the event and booking services, in-memory repository, and mock payment gateway to the HTTP server.
  - Added Build 4 API routes, OpenAPI documentation, curl examples, and API-level integration tests.
- **What was wrong / what I checked**:
  - The route module imported a future-build bearer-token guard and required authentication services that are not part of this build.
  - Route handlers and the HTTP server used incompatible calling conventions; search handlers also needed query strings converted into ordinary values.
  - Booking code imported a nonexistent `referenceCode` instead of the existing `newReference`; the earlier event-search test fixture imported incompatible Build 1 names.
  - A first `npm test` run exposed that stale event-search fixture; after replacing it with direct summary fixtures, all 56 tests passed, including HTTP flows using a server bound to port `0`.
  - The integration test verifies that a declined payment returns `PAYMENT_DECLINED`, leaves the stored booking pending, and can be cancelled; a successful payment charges only once.
- **What I changed**:
  - Integrated `src/http/app.js`, `src/http/routers.js`, `src/http/openapi.js`, `src/domain/errors.js`, and `src/services/bookingService.js`.
  - Added `docs/api-examples.md` and `test/api.test.js`; updated `test/openapi.test.js` and `test/eventSearch.test.js`.
  - Used the existing `src/domain/eventSearch.js`, `src/domain/bookingStateMachine.js`, and `src/lib/mockPaymentGateway.js`; removed the malformed, future-auth-only `src/http/guards,js`.
- **What I was unsure about**:
  - Nothing remained ambiguous after following the Build 4 requirement to identify callers with `x-user-id` and to keep declines retryable.

## Build 5 — SQLite and the overselling fix

### Entry 1: Persistent SQLite storage and atomic last-seat reservation

- **What I asked**:
  Preserve the existing Build 4 HTTP API and services, move server storage to
  `node:sqlite`, add parameterised repository methods and constraints, seed
  persistent data, and prove that 50 simultaneous bookings for one seat produce
  exactly one success.
- **What came back**:
  - `src/db/schema.sql` and `src/db/connection.js`
  - `src/repositories/sqlite.js`
  - `scripts/seed.js` and `scripts/oversell-demo.js`
  - `test/oversell.test.js`
  - SQLite-backed server startup and package scripts for `seed` and `oversell`
- **What was wrong / what I checked**:
  - Initial schema validation exposed an extra `NOT` in the `ticket_tiers.event_id`
    declaration. I corrected [schema.sql](../src/db/schema.sql) before rerunning checks.
  - `npm test` now passes all 58 tests, including 50 simultaneous bookings and
    closing/reopening a SQLite database.
  - `npm run oversell` reports 1 successful booking, 49 `SOLD_OUT` results,
    exactly 1 seat sold, and a capacity of 1.
  - Running `npm run seed` twice is idempotent.
  - After the full suite, I started the server with a temporary SQLite file and
    exercised the health check, OpenAPI document, static home page, all seven
    API routes, and expected auth, validation, ownership, payment, cancellation,
    not-found, and sold-out responses.
  - Stopped and restarted the server with the same database file; the event
    remained searchable and a new tier could be booked.
  - Corrected the stale Build 4 API examples that claimed server data was only
    in memory.
- **What I changed**:
  - Added the SQLite schema and connection, and replaced the server's default
    memory repository with a persistent repository in `src/server.js`.
  - Added the parameterised SQLite repository and atomic conditional `UPDATE`.
  - Added seed and oversell scripts, package scripts, persistence coverage,
    and Build 5 documentation.
- **What I was unsure about**:
  - Whether to keep the Build 4 event/tier naming and cents fields rather than
    rename them to the older workshop/kobo domain terms.
