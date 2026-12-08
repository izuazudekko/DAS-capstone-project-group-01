# Build 5: SQLite and the overselling fix

Build 5 replaces the server's in-memory data store with SQLite while keeping the
HTTP routes and application services unchanged.

## Persistent database

- Schema: `src/db/schema.sql`
- Connection: `src/db/connection.js`
- Repository: `src/repositories/sqlite.js`
- Database file: `data/craftlab.sqlite`
- Override location: set `DB_PATH`

Run `npm run seed` once to add an idempotent starter event and tier. The seed
only inserts each fixed seed record if it does not already exist.

## Atomic last-seat reservation

The booking service reserves inventory through:

```sql
UPDATE ticket_tiers
SET sold = sold + ?
WHERE id = ? AND sold + ? <= capacity
```

The row-change count decides the result. If no row changed, the service throws
`SOLD_OUT`. This is implemented in SQLite rather than with a JavaScript lock or
a check-then-write sequence.

A JavaScript lock variable would only coordinate requests inside one process
and would not protect other processes or provide database atomicity. Checking
availability first and writing second is unsafe because another request can
change the inventory between the two operations.

## Concurrency verification

Run `npm run oversell` to attempt 50 simultaneous bookings against one seat.

Run `npm test` to execute the automated concurrency and persistence tests.
