# CraftLab: Workshop & Studio Seat Booking (Course Capstone)

**Instructors publish studio workshops. Makers reserve seats. Studio staff check makers in with QR passes.**

This project builds a full-stack studio booking platform across nine weekly Build milestones in plain JavaScript (Node.js ES modules, zero external packages).

## The Three Hard Problems

1. **Overselling**: One bench seat remains and fifty makers click Reserve at the same instant. Exactly one must succeed.
2. **Refunds**: When a maker cancels, the refund depends on how close the workshop start time is, and released seats must return to inventory exactly once.
3. **Waitlists**: When a tier sells out and a seat opens, the longest-waiting maker gets a time-limited offer before it advances to the next person.

## Roles

| Role | Capabilities |
| :--- | :--- |
| **Instructor** | Create, edit, and publish workshops and pass tiers; view reservations for their own workshops only. |
| **Maker (Attendee)** | Browse and search workshops, reserve seats, complete mock payment, cancel for a refund, join waitlists, and view their passes. |
| **Studio Staff** | Scan QR passes at the studio door for workshops they are assigned to. Nothing else. |

## Project Layout

```text
src/domain/   plain rules: no I/O, no HTTP
scripts/      terminal scripts you run by hand
test/         automated tests using node:test
docs/         milestones, user stories, build guides, and AI log
```

## Quick Start (Builds 1 & 2)

Requires Node.js `22.13.0` or newer (no `npm install` needed; zero external dependencies).

```bash
node --version
npm test
npm run demo
npm run demo:search
npm run benchmark
npm run seed
npm run oversell
npm start
```

## Rules of the Road

- Work on a branch named `build-N` (e.g. `build-1`, `build-2`), open a pull request, and merge into `main`. Never push straight to `main`.
- Never commit secrets, passwords, or `.env` files.
- Money is always stored and calculated in **Naira's smallest unit: whole kobo** (non-negative integers, 100 kobo = ₦1.00), never decimals.
- You are responsible for every line in the repository.
