# Build 8 – Booking Expiry, Refunds, and Waitlists

## Overview
Build 8 improves the CraftLab booking system by adding unpaid booking expiry, refund handling, waitlist offer expiry, and scheduled jobs.

## Features Implemented
- Unpaid bookings expire after 15 minutes.
- Expired bookings return their seats to inventory.
- Seats are released only once.
- Paid bookings support mock refunds.
- Duplicate cancellations are prevented.
- FIFO waitlist logic offers seats to the longest-waiting maker.
- Expired waitlist offers advance to the next maker.
- A scheduled job checks for expired unpaid bookings every 60 seconds.
- Atomic seat reservation prevents overselling.

## Testing
The following commands were run successfully:

```bash
npm.cmd test
npm.cmd run demo
npm.cmd run benchmark
npm.cmd run oversell
```

**Test results:** 68 tests passed, 0 failed.

**Overselling results:**
- Successful bookings: 1
- SOLD_OUT results: 49
- Seats sold: 1
- Capacity: 1

**Benchmark results:**
- Array.find(): 573.333 ms
- Map.get(): 0.390 ms
- Map.get() was approximately 1,468.2 times faster.

## Limitations
- The waitlist logic is tested in the in-memory system but is not connected to the SQLite API.
- The exact time-based refund policy still needs confirmation against the course requirements.

## Conclusion
Build 8 adds important booking reliability features. Automated tests and demonstrations confirmed that the implemented features work as expected.