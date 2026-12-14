# CraftLab: Workshop & Studio Seat Booking (Course Capstone)

**Organizers publish workshops. Customers reserve seats. Assigned staff check in paid ticket holders.**

This project builds a full-stack studio booking platform across nine weekly Build milestones in plain JavaScript (Node.js ES modules, zero external packages).

## The Three Hard Problems

1. **Overselling**: One bench seat remains and fifty makers click Reserve at the same instant. Exactly one must succeed.
2. **Refunds**: When a maker cancels, the refund depends on how close the workshop start time is, and released seats must return to inventory exactly once.
3. **Waitlists**: When a tier sells out and a seat opens, the longest-waiting maker gets a time-limited offer before it advances to the next person.

## Roles

| Role | Capabilities |
| :--- | :--- |
| **Instructor** | Create, edit, and publish workshops and pass tiers; view reservations for their own workshops only. |
| **Customer (Attendee)** | Register, browse and search workshops, reserve seats without payment, cancel unpaid reservations, join waitlists, and view reservation status. Unpaid reservations do not grant admission and expire after 15 minutes. |
| **Staff** | Scan paid QR tickets for workshops they are assigned to. Unpaid reservations cannot be checked in. |

Online payment is not available in the public beta. The retained mock-payment implementation is not available through the public booking API; no real payment gateway is connected.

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
## Debugging Exercise – Preventing Overselling

Problem: Multiple users could attempt to book the last available seat at the same time, potentially causing the workshop to become oversold.

Investigation: I used the overselling demonstration script to send 50 booking requests simultaneously for a workshop with only one available seat.

Solution: The booking system uses an atomic reserveSeats() operation in the repository. This ensures that only one request can successfully reserve the remaining seat.

Testing: I ran npm.cmd run oversell.

Result:

Successful bookings: 1

SOLD_OUT results: 49

Seats sold: 1

Capacity: 1

The test confirmed that the system prevents overselling when multiple booking requests happen simultaneously.
## Benchmark Results – Array.find() and Map.get()

**Purpose:** Compare the performance of `Array.find()` and `Map.get()` when looking up reservations.

**Test setup:**
- Dataset size: 100,000 reservations
- Lookup sample: 500 reference lookups

**Results:**
- `Array.find()` (O(n)): 497.784 ms
- `Map.get()` (O(1)): 0.335 ms
- `Map.get()` was 1,486.4x faster.

**Conclusion:** `Map.get()` performed significantly faster than `Array.find()` because it provides constant-time lookups on average, while `Array.find()` scans through the array.
