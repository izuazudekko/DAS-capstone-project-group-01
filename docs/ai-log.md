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
