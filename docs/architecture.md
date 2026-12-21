# CraftLab Build 10 architecture

This describes the current Build 10 application, including its Stage 1–3
corrections. Milestone records in `docs/build-*.md` describe earlier states and
should not be used as current API or deployment instructions.

## Structure and boundaries

```mermaid
flowchart TD
  Browser["Browser pages (public/)"] --> Http["HTTP app and routers (src/http/, src/routes/)"]
  Http --> Services["Application services (src/services/)"]
  Services --> Domain["Domain rules (src/domain/)"]
  Services --> Repositories["Repository interface / adapters (src/repositories/)"]
  Repositories --> SQLite["SQLite schema, migrations and connection (src/db/)"]
  Http --> Lib["Auth, tickets, rate limits and demo payment helpers (src/lib/)"]
```

- `src/http/` serves static assets, parses HTTP requests, applies middleware,
  rate limits, and registers API routes. `src/routes/` contains authentication
  route registration. Route handlers enforce roles and call services.
- `src/services/` coordinates use cases and authorization ownership decisions.
  Services call repository methods and domain policies; SQLite transaction
  boundaries remain in the SQLite adapter.
- `src/domain/` contains state transitions, input rules, refund and expiry
  calculations, and waitlist/inventory rules that can be tested independently.
- `src/repositories/memory.js` and `src/repositories/sqlite.js` implement the
  same application-facing persistence operations for tests and runtime.
- `src/db/` owns SQLite schema, additive migrations, initialization and
  connection lifecycle.
- `src/lib/` contains password/token/ticket helpers, demo payment behavior and
  bounded in-process rate limiting. `public/` contains browser UI assets;
  `scripts/` contains seed and demonstration utilities; `test/` contains
  `node:test` coverage.

## Current model and terminology

The application calls a public offering an **event**, a purchasable category a
**ticket tier**, a seat allocation a **booking**, and a physical/online venue
option a **location**. An event can have multiple locations. Ticket tiers are
inventory units and may belong to a location. Prices and booking amounts are
integer `priceCents`/`amountCents` values (whole kobo in the current UI).

SQLite stores users, events, event locations, ticket tiers, bookings,
event-specific staff assignments, and waitlist entries. Existing installations
are upgraded additively; the Stage 2 migration adds nullable
`waitlist_entries.booking_reference` and its unique index so an accepted offer
can recover its original booking after a lost HTTP response.

## Authentication and access boundaries

Public signup creates attendee accounts only. Organizer and staff accounts are
not created or elevated by public signup; a trusted operator provisions those
roles using an approved administrative process. Bearer tokens identify the
user and role. Routes require attendee, organizer, or staff roles. Booking
reads and mutations are owner-scoped; organizers manage their own events;
check-in requires staff assigned to that event. Ticket codes are signed and
checked against booking state and event assignment.

## Booking and payment lifecycle

1. An attendee books a published ticket tier. The repository atomically
   reserves the requested seats and stores a `pending` booking with the price
   derived from the tier, not a client-supplied amount.
2. Pending bookings reserve inventory for 15 minutes. A declined demo payment
   releases the payment claim and can be retried until the same expiry.
3. Successful demo payment completes the existing booking payment transition,
   records its charge state and returns a signed ticket code. It does not call
   a real payment processor.
4. Staff check-in changes a valid paid booking once, scoped to an event staff
   assignment.
5. Pending cancellation or expiry releases the reserved seats once. A paid
   cancellation computes an integer refund based on time remaining: 100% at
   least 7 days, 75% from 3 to under 7 days, 50% from 1 to under 3 days, and
   0% under 24 hours or at/after event start. Zero-refund cancellation skips
   the gateway. Successful refunds release seats through the existing
   protected refund completion path.

## Waitlist conversion and inventory accounting

Waitlist entries are FIFO by `created_at`, then `id`. When seats become
available, the queue head is offered its full requested quantity for 15
minutes. A head that requests too many seats blocks later smaller requests;
the service does not partially offer or skip it.

`ticket_tiers.sold` represents all allocated seats: temporary offered
reservations, pending bookings, and paid bookings. Issuing an offer increments
`sold` by the full quantity. Acceptance transactionally inserts a pending
booking and links the entry through `booking_reference`, while retaining the
existing allocation; acceptance must not increment `sold` again. Repeated
acceptance returns the linked booking. Offer expiry or cancellation releases
the offer allocation once. Pending-booking expiry/cancellation and successful
refund completion release the booking allocation once. An accepted entry is
not eligible for the offer-expiry release path.

SQLite uses transactions and conditional status updates for inventory and
state changes. The memory adapter mirrors the state outcomes for tests.

## Expiry and recovery

The server initializes the database and services, then runs expired-offer
cleanup, expired-pending-booking cleanup, and queue reconciliation before
calling `server.listen`. The expiry services use injected clocks and process
the deadline inclusively. A periodic recovery cycle repeats both expiry
operations and reconciliation. Reconciliation examines tiers with waiting
entries and available capacity; offer issuance is conditional and protected
against duplicate active offers/capacity overruns, so repeating reconciliation
after an interrupted release-to-offer sequence is safe.

## Deployment shape

The current storage model is SQLite. Deploy one application instance against a
persistent local volume, set a persistent `DB_PATH`, restrict file access,
back up the database and verify restoration. Do not run multiple replicas
against the same SQLite file or assume an unverified network filesystem is
safe. HTTPS, production secrets, trusted proxy IPs, persistent storage and
host-level backups remain deployment configuration responsibilities. CraftLab
has not yet been deployed.
