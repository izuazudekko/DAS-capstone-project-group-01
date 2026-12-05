# Build 2: Search, Sorting, User Stories & Automated Tests

*Week 5 — building cleanly on Build 1's domain core, with money in Naira (`₦`) / kobo.*

## What This Build Delivers

- **Draft & publish lifecycle (`src/domain/inventory.js`)**: workshops start in `draft` status, tiers track `sold` and `seatsAvailable` in whole kobo, `publishWorkshop` / `unpublishWorkshop` toggle visibility (throwing `INVALID_STATE` if no tiers exist), and `listWorkshopSummaries` hides drafts by default.
- **Custom stable merge sort (`src/domain/sorting.js`)**: `mergeSort(items, compare)` implemented directly without `Array.prototype.sort`, returning a new array in `O(n log n)` time while preserving input order on ties.
- **Pure workshop search (`src/domain/workshopSearch.js`)**: `filterWorkshops`, `sortWorkshops`, and `searchWorkshops` supporting keyword queries (`q`), case-insensitive `city`, inclusive `from`/`to` dates (date-only `to` covers the full day), `maxPriceKobo` budget filtering, `onlyAvailable`, and tie-breaking comparators (`date`, `price`, `availability`).
- **Original product backlog (`docs/user-stories.md`)**: `Given / When / Then` criteria for `S02`–`S08` and `S16`.
- **Automated tests (`test/*.test.js`)**: `node:test` + `node:assert/strict` coverage for Build 1 and Build 2 rules, stability, non-mutation, and every `ERROR_CODES` value.

## Files to Read in Order

1. [errors.js](../src/domain/errors.js) — `ERROR_CODES` including `INVALID_STATE`
2. [sorting.js](../src/domain/sorting.js) — pure, stable `mergeSort`
3. [inventory.js](../src/domain/inventory.js) — draft/publish lifecycle, `listWorkshopSummaries`, and Build 1 rules
4. [workshopSearch.js](../src/domain/workshopSearch.js) — pure filter, sort, and search pipeline
5. [user-stories.md](user-stories.md) — full acceptance criteria
6. [test/](../test) — `node:test` suites

## Done When

- `npm test` runs all tests with zero failures.
- `npm run demo` prints the Build 1 booking story in Naira (`₦`).
- `npm run demo:search` demonstrates draft hiding, city/budget/date filtering, and stable merge sort in Naira (`₦`).
- `npm run benchmark` still passes cleanly.
- Your `build-2` pull request is reviewed and merged into `main`, with `docs/ai-log.md` updated.
