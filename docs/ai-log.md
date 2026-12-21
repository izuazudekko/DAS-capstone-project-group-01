# AI Collaboration Log

This file preserves milestone-era notes. Some entries below are historical
implementation claims, not descriptions of the current application. Current
behavior is documented in the README, API examples, architecture document,
source and tests. Text explicitly marked **Not recorded** was not recoverable
from repository evidence or available conversation records and is left
unfilled rather than reconstructed.

The Stage 1–3 entries below describe correction work in the existing Build 10
project; they do not represent a new build number. The historical test result
of **136 passed, 0 failed** is recorded from a prior verification report. It
is not a guarantee about the current working tree.

## Stage 1 — Refund policy and booking expiry (Build 10 correction)

- **AI-assisted task recorded:** Implement the approved pure time-tiered
  refund policy, integrate it with paid booking cancellation, retain refund
  claim/reconciliation protections, centralize the 15-minute booking expiry
  rule, and add focused policy/integration tests.
- **Repository evidence:** `src/domain/refund.js`,
  `src/domain/bookingExpiry.js`, booking-service integration, and
  `test/refund.test.js` / `test/refundIntegration.test.js` are present.
- **Verified policy:** 100% at 7 days or more; 75% from 3 to under 7 days;
  50% from 1 to under 3 days; 0% under 24 hours or at/after event start.
- **Recorded test evidence:** The project history reports a later complete
  suite result of 136 passed and 0 failed. A distinct Stage 1-only count is
  **Not recorded** here.
- **Human review/approval:** The conversation records user approval of the
  refund tiers and requests to preserve refund claims, reconciliation, expiry,
  and existing tests. Other independent review details are **Not recorded**.
- **AI tool/model and exact prompt transcript:** **Not recorded**.

## Stage 2 — Waitlist reservation lifecycle (Build 10 correction)

- **AI-assisted task recorded:** Add full-quantity temporary offers, 15-minute
  offer and payment windows, FIFO ordering, durable acceptance linkage,
  idempotent recovery, expiry/cancellation release, inventory accounting,
  startup cleanup and queue reconciliation across SQLite and memory adapters.
- **Repository evidence:** Waitlist service/repository implementations, the
  additive booking-reference migration, startup recovery in `src/server.js`,
  and `test/waitlistLifecycle.test.js` are present. Accepted bookings use the
  existing payment and ticket flow.
- **Recorded test evidence:** The historical complete-suite result available
  in this project record is 136 passed and 0 failed; separate Stage 2 counts
  are **Not recorded** in this entry.
- **Human review/approval:** The conversation records approval of the
  lifecycle rules and a request for independent read-only review. A complete
  test-by-test sign-off record is **Not recorded**.
- **AI tool/model and exact prompt transcript:** **Not recorded**.

## Stage 3 — Security corrections (Build 10 correction)

- **AI-assisted task recorded:** Replace unsafe organizer tier-name HTML
  interpolation with safe DOM text construction; strengthen production auth
  and ticket secret validation; add endpoint rate limits while retaining
  trusted-proxy handling and existing business flows.
- **Repository evidence:** `public/js/organizer.js`, `src/config.js`,
  `src/http/app.js`, `src/lib/rateLimit.js`, and
  `test/securityStage3.test.js` contain the relevant implementation/tests.
- **Recorded test evidence:** A prior verification report gives 136 passed and
  0 failed for the complete suite. This is historical and does not assert the
  current tree passes.
- **Human review/approval:** The conversation records the security audit and
  implementation request. Further independent review details are **Not
  recorded**.
- **AI tool/model and exact prompt transcript:** **Not recorded**.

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
  **Not recorded.** The former fill-in prompt was unfinished; no result is
  claimed here.
- **What I changed**:
  **Not recorded.** The former fill-in prompt was unfinished; no change list
  is reconstructed here.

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
  **Not recorded.** The former fill-in prompt was unfinished; no verification
  is claimed here.
- **What I changed**:
  **Not recorded.** The former fill-in prompt was unfinished; no change list
  is reconstructed here.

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

## Build 7 — Login, roles, and connected app

### Entry 1: Authentication and full-stack integration

- **What I asked**:
  Implement `scrypt` password hashing, HS256 signed and expiring bearer tokens,
  signup/login/current-user routes, server-side role and ownership checks,
  connected browser pages, and automated Build 7 acceptance tests.
- **What came back**:
  - Added password and token primitives, auth service/routes, HTTP guards, and
    bearer-token enforcement across event and booking routes.
  - Added a `password_hash` SQLite column with migration support for existing
    databases, plus auth-aware repositories and error codes.
  - Added login, my-tickets, and organizer browser pages with loading and error
    states, and replaced mock browser data with real `fetch` calls.
  - Added Build 7 API, guide, OpenAPI, password/token, and HTTP integration
    coverage.
- **What was wrong / what I checked**:
  - The first test run found duplicate auth imports in `src/http/app.js`; this
    was removed before rerunning.
  - The browser pass found that public search cards used `tiers`, while API
    summaries provide `minPriceCents`; the card renderer was corrected and the
    browser verified a real organizer signup, event creation, tier creation,
    publishing, attendee signup, booking, payment, and my-tickets display.
  - The API integration test then passed signup/login, missing/edited/expired/
    wrong-algorithm tokens, role denial, organizer ownership, and attendee
    booking ownership.
  - `npm test` passed 59 tests after the integration additions.
  - Seed, domain demo, search demo, benchmark, and oversell scripts all ran
    successfully. The oversell script confirmed exactly one success and 49
    `SOLD_OUT` results for one seat.
- **What I changed**:
  - Replaced stale Build 4 `x-user-id` API behavior with bearer authentication.
  - Changed cross-attendee booking reads and cancels to `NOT_FOUND` and kept
    cross-organizer event changes at `FORBIDDEN`.
  - Updated API examples and milestones, and added [build-7.md](build-7.md).
- **What I was unsure about**:
  - Whether `staff` signup should be available in the public signup form. The
    API accepts it as required, and the browser signup form exposes it because
    the specification names three roles, while staff has no separate Build 7
    page or capabilities.
## Build 8 — Expiry, Refunds, Waitlists, and Testing

### Entry 1: Build 8 Implementation and Verification

- **What I asked**:
  Implement booking expiry, scheduled jobs, refund handling, FIFO waitlists, and tests for Build 8.

- **What came back**:
  - Added unpaid booking expiry after 15 minutes.
  - Added a scheduled expiry job.
  - Added refund handling and duplicate cancellation protection.
  - Added FIFO waitlist offer expiry tests.
  - Used atomic seat reservation to prevent overselling.

- **What was wrong / what I checked**:
  - Verified that bookings expire and seats return correctly.
  - Verified that duplicate cancellations are rejected.
  - Verified FIFO waitlist ordering and offer expiry.
  - Ran all four verification commands successfully.
  - All 68 tests passed.
  - Overselling test produced 1 successful booking and 49 `SOLD_OUT` results.
  - Benchmark: `Map.get()` was 1,468.2x faster than `Array.find()`.

- **What I changed**:
  - Added expiry service, scheduled job, refund handling, and waitlist expiry tests.
  - Updated benchmark documentation.

- **What I was unsure about**:
  - Time-based refund rules still need confirmation.
  - **Historical Build 8 snapshot:** waitlist functionality was not yet
    connected to the SQLite API at that point. This was later changed; see the
    Stage 2 correction record above and current architecture documentation.

---

## Build 9 — QR Check-in, CI, Security & Demo Readiness

### Entry: Signed QR tickets and staff check-in

- **What I asked**:
  Implement signed HMAC-SHA256 ticket tokens, QR display for paid bookings, staff-only check-in, duplicate and forged rejection, security headers and rate limiting, CI, and Build 9 tests from the finished Build 8 state.
- **What came back**:
  - Ticket signing and verification helpers.
  - Atomic SQLite check-in and `checked_at` tracking.
  - Staff check-in API and browser page.
  - Externalized browser scripts for CSP compatibility.
  - CI workflow, environment template, and security checklist.
- **What was wrong / what I checked**:
  - The project did not contain `public/js/qr.js`, so a vendored QR entry-point was added and the tickets page calls only `QRCode`.
  - Existing page inline scripts were externalized so the CSP remains strict.
  - Existing Build 8 tests were run before and after the Build 9 changes.
  - Build 9 tests cover signed payload privacy, forged codes, wrong events, wrong roles, duplicates, cancellations, and simultaneous scans.
- **What I changed**:
  - Added ticket and check-in services, repository atomic update, security middleware, rate limiters, and external page scripts.
- **What I was unsure about**:
  - Staff-to-event assignment is not represented by a separate database table, so the API accepts an event ID and rejects tickets whose booking event differs.

### Post-audit integration corrections

- **What was corrected**:
  - Replaced the mock-only public homepage booking flow with live event search and API-backed booking/payment.
  - Added SQLite waitlist entries and waitlist join/list/cancel/accept API endpoints.
  - Added scheduled waitlist offer expiry alongside booking expiry.
  - Added a comprehensive endpoint audit suite covering health, OpenAPI, static assets, authentication, bookings, waitlists and unknown routes.
- **What remains environment-dependent**:
  - GitHub Actions can only execute after a push or pull request reaches GitHub.

### Runtime repair: booking button and expiry jobs

- **What was wrong**:
  - Available homepage buttons could receive an invalid disabled attribute and the checkout did not become clickable.
  - `node:sqlite` `DatabaseSync` in this environment has no `transaction()` method.
  - An existing SQLite database could lack refund/check-in columns that were only created for fresh databases.
  - Compact ticket text initially exceeded the supported QR encoder size.
- **What was changed**:
  - Set `button.disabled` explicitly only when an event is sold out.
  - Replaced `db.transaction()` calls with `BEGIN`, `COMMIT` and `ROLLBACK`.
  - Added runtime migrations for `charge_id`, `paid_at`, `cancelled_at`, `refund_id`, `refunded_at` and `checked_at`.
  - Switched ticket payload encoding to a compact binary reference/time format.
- **What was verified**:
  - `npm test` passes 79 tests.
  - Live `/health`, `/`, `/api/events`, signup, login, booking, payment and tickets rendering were exercised.
  - Live browser Pay now flow creates a pending booking and a paid booking with a QR canvas.
