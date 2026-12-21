# Running Build 1 in VS Code

> **Archived Build 1 walkthrough.** The hard-coded path and exercises below
> belong to the original Build 1 environment and may not match this checkout.
> For the current Build 10 setup and supported Node.js version, follow the
> root README instead.

This guide walks you through opening, running, debugging, and completing Build 1 inside **Visual Studio Code**.

---

## 1. Open the Project in VS Code

1. Open **VS Code**.
2. Go to **File → Open Folder…** (`⌘O` on macOS).
3. Select this folder:
   ```text
   /Users/mac/.gemini/antigravity/scratch/workshop-booking-capstone
   ```
   *(You can also launch it from your macOS Terminal with `code /Users/mac/.gemini/antigravity/scratch/workshop-booking-capstone`.)*

---

## 2. Check Your Node.js Version

1. Open VS Code's integrated terminal: **Terminal → New Terminal** (``⌃` ``).
2. Run:
   ```bash
   node --version
   ```
3. The course spec expects **`v22.13.0` or newer**.
   - Your machine currently has `v20.19.6`, which runs all Build 1 scripts cleanly.
   - To upgrade to the latest LTS if required by your instructor, download it from <https://nodejs.org> and restart the VS Code terminal.

> There is nothing to `npm install`. Build 1 uses zero external packages.

---

## 3. Run Build 1 from the VS Code Terminal

In the VS Code integrated terminal (make sure `pwd` prints `.../workshop-booking-capstone`):

### Run the Terminal Demo (Build 1 — Naira)

```bash
npm run demo
```

You should see Maya Lin booking 2 seats at `₦15,000.00` each (`₦30,000.00` total), Kwame Boateng refused with `SOLD_OUT`, Elena Alvarez selling out the tier, two waitlist joins, reference lookup, cancellation, and `ALREADY_CANCELLED`.

### Run the Search & Merge Sort Demo (Build 2)

```bash
npm run demo:search
```

You should see Lagos/Abuja workshops searched by query, filtered by availability and `maxPriceKobo`, and sorted in Naira (`₦`) using our stable `mergeSort`.

### Run the Automated Tests (Build 2)

```bash
npm test
```

Runs `node --test` across all files in `test/` with zero external packages.

### Run the Big O Lookup Benchmark (Build 1)

```bash
npm run benchmark
```

You should see `100,000` reservations and `500` lookups compared between `Array.find` (`O(n)`) and `Map.get` (`O(1)`), with `Map.get` running hundreds/thousands of times faster.

**Try the Big O experiment:**
1. Open [scripts/benchmark-lookup.js](../scripts/benchmark-lookup.js) in VS Code.
2. Change `const BOOKINGS = 100_000;` to `200_000` and save (`⌘S`).
3. Re-run `npm run benchmark` in the terminal—notice `Array.find` roughly doubles while `Map.get` stays flat.
4. Change `BOOKINGS` back to `100_000` when finished.

---

## 4. Run or Debug with One Click in VS Code

A ready-to-use configuration is included in [.vscode/launch.json](../.vscode/launch.json):

1. Open the **Run and Debug** sidebar (`⇧⌘D`).
2. Select **Build 1: Run Demo (Naira)**, **Build 1: Run Lookup Benchmark**, **Build 2: Run Search & Sort Demo**, or **Build 2: Run All Tests (node:test)**.
3. Press **F5** (or click the green Play icon) to run it directly in VS Code's integrated terminal.
4. To step through the code line by line, click the gutter next to any line in [src/domain/inventory.js](../src/domain/inventory.js), [src/domain/sorting.js](../src/domain/sorting.js), or [src/domain/workshopSearch.js](../src/domain/workshopSearch.js) to set a red breakpoint, then press **F5**.

---

## 5. Read the Code in Order

Open these files in the VS Code Explorer (`⇧⌘E`) in order:

1. [src/domain/errors.js](../src/domain/errors.js) — `DomainError` and `ERROR_CODES`
2. [src/domain/ids.js](../src/domain/ids.js) — `node:crypto` UUIDs and readable reference codes
3. [src/domain/waitlistQueue.js](../src/domain/waitlistQueue.js) — `O(1)` linked-list `WaitlistQueue` with `#head`, `#tail`, `#size`
4. [src/domain/inventory.js](../src/domain/inventory.js) — pure booking, kobo validation, draft/publish, and waitlist rules
5. [src/domain/sorting.js](../src/domain/sorting.js) — pure, stable `O(n log n)` `mergeSort`
6. [src/domain/workshopSearch.js](../src/domain/workshopSearch.js) — pure `filterWorkshops`, `sortWorkshops`, and `searchWorkshops`
7. [docs/user-stories.md](user-stories.md) — product backlog (`S02`–`S08`, `S16`) and acceptance criteria
8. [test/](../test) — `node:test` automated test suites

---

## 6. Finish Your Git Workflow

When you are ready to ship (after reviewing every file and filling in [docs/ai-log.md](ai-log.md)):

```bash
git init -b main
git add .
git commit -m "chore: initialize project docs"
git checkout -b build-2
git status
```

Then push to your remote repository on `build-2` and open a pull request into `main`.
