# Product Backlog & User Stories

This backlog defines the user stories, acceptance criteria, and definition of done for **CraftLab: Workshop & Studio Seat Booking**. All money is stored in whole **kobo** (`100 kobo = ₦1.00`), never decimals.

---

## Definition of Done

- Plain JavaScript ES modules with zero external dependencies.
- Pure domain rules live in `src/domain/` with no terminal, file, or HTTP I/O.
- Automated `node:test` tests cover every acceptance criterion and error code.
- Changes are reviewed, logged in `docs/ai-log.md`, and merged from a `build-N` branch into `main`.

---

## Build 1 & Build 2 Stories

### S02: As an instructor, I want to register a studio workshop with title, city, studio, and date, so that makers can discover it later
- **Given** a valid instructor, **when** they register a workshop with title, instructor name, city, studio, and an ISO date, **then** it is stored in `draft` status with a unique `id` and remains hidden from public listings (`publishedOnly = true`).
- **Given** a blank title, missing city/studio, or an invalid calendar date, **when** the instructor submits the workshop, **then** it is rejected with `DomainError` (`VALIDATION`) and nothing is stored.

### S03: As an instructor, I want to configure pass tiers with whole-kobo prices and seat counts, so that makers can choose how to attend
- **Given** a draft or published workshop, **when** the instructor adds a `"Bench Pass"` tier at `500_000` kobo (`₦5,000.00`) with capacity `25`, **then** the tier is saved with `sold = 0` and `seatsAvailable = 25`.
- **Given** a fractional or negative kobo price, or a capacity under `1`, **when** the instructor adds a tier, **then** it is rejected with `VALIDATION`.
- **Given** an unknown workshop ID, **when** the instructor adds a tier, **then** it is rejected with `NOT_FOUND`.

### S04: As an instructor, I want to publish and unpublish a workshop, so that I control when seats appear publicly
- **Given** a draft workshop that has at least one pass tier, **when** the instructor publishes it, **then** its status becomes `published` and it appears in `listWorkshopSummaries(store)`.
- **Given** a draft workshop with zero pass tiers, **when** the instructor tries to publish it, **then** it is rejected with `INVALID_STATE` and stays in `draft` status.
- **Given** a published workshop, **when** the instructor unpublishes it, **then** its status returns to `draft` and it is hidden from public listings again (while unknown IDs throw `NOT_FOUND`).

### S05: As a maker, I want to search, filter, and sort published workshops, so that I can find a session that fits my budget and schedule
- **Given** published workshops such as `"Ikeja Robotics Lab"` and `"Port Harcourt Ceramics Studio"`, **when** a maker searches for `"CERAMICS"`, **then** only `"Port Harcourt Ceramics Studio"` is returned.
- **Given** workshops across Lagos and Abuja, **when** a maker filters by city `"abuja"`, **then** only Abuja workshops are returned regardless of letter casing.
- **Given** workshops with varying pass prices (and possibly one with no tiers), **when** a maker sets `maxPriceKobo` and sorts by `'price'`, **then** only workshops whose cheapest tier is within budget are returned, cheapest first, and tier-less workshops are excluded from price filtering (or placed last when sorting all workshops by price).
- **Given** two workshops starting at the same timestamp, **when** a maker sorts by `'date'`, **then** ties break alphabetically by title (and then by ID).
- **Given** a workshop starting at `17:00` UTC on `2026-12-10`, **when** a maker filters with `to: '2026-12-10'`, **then** that workshop is included because a date-only `to` covers the entire day.
- **Given** an invalid date string, a decimal/negative `maxPriceKobo`, or an unknown `sortBy` value, **when** a maker searches, **then** it is rejected with `VALIDATION`.
- **Given** any catalog array, **when** it is filtered or sorted, **then** the caller's original array is never mutated.

### S06: As a maker, I want to reserve 1 to 10 seats in a tier, so that my bench spot is secured
- **Given** a workshop tier with `3` seats available, **when** a maker reserves `2` seats, **then** a confirmed reservation is stored with a readable `WK-XXXX-XXXX` reference, `totalKobo` is calculated in whole kobo, `sold` increases by `2`, and `1` seat remains.
- **Given** `1` seat left, **when** a maker attempts to book `2` seats, **then** it fails with `SOLD_OUT` and neither seat counts nor reservation maps change.
- **Given** a seat quantity of `0`, `-2`, `1.5`, or `11`, **when** a maker attempts to book, **then** it fails with `VALIDATION`.

### S07: As a maker, I want to cancel a reservation by ID or reference code, so that unused seats go back to the studio *(Build 1 rules; refunds in Build 8)*
- **Given** a confirmed reservation for `2` seats, **when** it is cancelled once, **then** its status becomes `'cancelled'`, `2` seats return to `seatsAvailable`, and `nextInWaitlist` is surfaced.
- **Given** an already-cancelled reservation, **when** cancellation is attempted again, **then** it fails with `ALREADY_CANCELLED` and seats are not incremented again.

### S08: As a maker, I want to join a first-in-first-out waitlist when a tier lacks seats, so that I am next in line if someone cancels *(Build 1 queue; offers in Build 8)*
- **Given** a sold-out tier, **when** makers join the waitlist, **then** `WaitlistQueue` enqueues and dequeues them in `O(1)` FIFO order using a linked list.
- **Given** a tier that still has enough seats for the requested count, **when** a maker tries to join the waitlist, **then** it is rejected with `CONFLICT`.

### S16: As a team, I want automated tests to run on every change, so that regressions are caught immediately
- **Given** the project repository, **when** anyone runs `npm test`, **then** Node's built-in `node:test` runner executes all test suites and exits non-zero if any assertion fails *(Build 2)*.
- **Given** a push to GitHub, **when** CI executes, **then** `npm test` runs automatically on every push *(Build 9)*.
