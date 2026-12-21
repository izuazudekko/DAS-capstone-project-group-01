# Historical Build Milestones

This table records the original learning milestones, not the current delivery
status. Builds 1–10 exist in the repository; Build 10 remains current. Stage
1–3 are corrections to Build 10, not additional builds. Current implementation
and deployment status are in the README and security checklist.

Each build follows four steps: **Gap lesson → Prompt and build → Review → Ship** on a `build-N` branch merged via pull request into `main`.

| Build | Focus | You Deliver | New Ideas Practised |
| :--- | :--- | :--- | :--- |
| 1 | Domain core in the terminal | Workshops, pass tiers, bookings with capacity rule, FIFO linked-list waitlist, `O(1)` lookup by reference | Node modules, `Map`, linked-list queue, classes, `DomainError`, whole-kobo money, Big O |
| 2 | Search, sorting & first tests | Search, filter, and sort workshops with merge sort; user-story backlog; automated tests | `node:test`, pure functions, comparators, sort stability, acceptance criteria |
| 3 | Architecture, state machine & server skeleton | Layered architecture, reservation lifecycle state machine, HTTP server with `/health` and static assets | `node:http`, status codes, routers, state diagrams |
| 4 | Working REST API (in memory) | Create, publish, search, reserve, mock-pay, and cancel over HTTP | `async`/`await`, dependency injection, repositories, REST design |
| 5 | SQLite & the overselling fix | Persistent SQLite storage; reproduce and fix the last-seat concurrency race | SQL, atomic `UPDATE` constraints, parameterised queries, concurrency |
| 6 | Frontend on mock data | Browse/filter workshops, choose tier & seats, countdown checkout, mock card payment | DOM, forms, browser ES modules, accessibility |
| 7 | Login, roles & connected app | Signup/login, Instructor/Maker/Staff roles, private data boundaries, frontend wired to API | `fetch`, password hashing, tokens, authentication vs authorisation |
| 8 | Refunds, waitlists, expiry & tests | Time-window refund policy, cancellations, expiring waitlist offers, unpaid expiry, debugging | Controllable clock in tests, boundary cases, scheduled jobs |
| 9 | QR check-in, CI & security | Signed QR passes, staff door check-in, forged/duplicate scan rejection, security headers, rate limits, CI | Signing vs encrypting, GitHub Actions, security headers, secrets |


## Historical progress snapshot

| Build | Status | Guide |
| :--- | :--- | :--- |
| 1 | Complete | [build-1.md](build-1.md) |
| 2 | Complete | [build-2.md](build-2.md) |
| 3 | Complete | [build-3.md](build-3.md) |
| 4 | Complete | [build-4.md](build-4.md) |
| 5 | Complete | [build-5.md](build-5.md) |
| 6 | Complete | [build-6.md](build-6.md) |
| 7 | Complete | [build-7.md](build-7.md) |
| 8 | Complete (historical) | [build-8.md](build-8.md) |
| 9 | Complete (historical) | [build-9.md](build-9.md) |
| 10 | Current project structure; amendments recorded | [build-10.md](build-10.md) |
