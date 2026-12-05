# Build 1: Domain Core in the Terminal

*Week 4 — starting from an empty folder.*

## What This Build Delivers

- Workshop creation (`createWorkshop`) and pass tier configuration (`addTier`) with whole-kobo pricing and seat capacities.
- Atomic seat reservations (`bookSeats`) for 1 to 10 seats per tier; insufficient capacity throws `DomainError` (`SOLD_OUT`) without mutating state.
- Idempotent-guarded cancellations (`cancelReservation`) that release seats once and throw `ALREADY_CANCELLED` on a second attempt.
- Fast `O(1)` lookup by readable reservation reference (`findReservationByReference`) backed by a `Map`.
- First-in-first-out waitlist (`WaitlistQueue`) implemented as a singly linked list with private fields (`#head`, `#tail`, `#size`) so `enqueue`, `dequeue`, `peek`, and `size` all run in `O(1)` time.

## Files to Read in Order

1. `src/domain/errors.js` — `DomainError` and `ERROR_CODES`
2. `src/domain/ids.js` — cryptographic UUIDs (`newId`) and unambiguous read-aloud reference codes (`newReference`)
3. `src/domain/waitlistQueue.js` — `O(1)` linked-list `WaitlistQueue`
4. `src/domain/inventory.js` — store factory and pure domain rules
5. `scripts/demo.js` — end-to-end terminal walkthrough
6. `scripts/benchmark-lookup.js` — `Array.find` (`O(n)`) vs `Map.get` (`O(1)`) timing comparison

## Done When

- `npm run demo` prints the full story: a workshop tier sells out, an over-capacity request is refused (`SOLD_OUT`), two makers join the waitlist, a reservation is found by reference, a cancellation frees seats and blocks double-cancelling, and the next waitlisted maker is named.
- `npm run benchmark` demonstrates `Map.get` outperforming `Array.find` by orders of magnitude over 100,000 reservations, and you can explain why in Big O terms (`O(1)` hash lookup vs `O(n)` linear scan).
- Your `build-1` branch pull request is reviewed and merged into `main`, with an entry recorded in `docs/ai-log.md`.
