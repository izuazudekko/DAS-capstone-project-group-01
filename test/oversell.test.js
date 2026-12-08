import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';

async function createLastSeatFixture(dbPath) {
  const repository = createSqliteRepository({ dbPath });
  await repository.insertEvent({
    id: 'race-event',
    organizerId: 'race-organizer',
    title: 'Last Seat Race',
    city: 'Lagos',
    venue: 'CraftLab',
    startsAt: '2027-02-10T18:00:00Z',
    status: 'published',
  });
  await repository.insertTier({
    id: 'race-tier',
    eventId: 'race-event',
    name: 'Final Seat',
    priceCents: 2500,
    capacity: 1,
    sold: 0,
  });
  return repository;
}

test('50 simultaneous bookings sell exactly one seat', async () => {
  const repository = await createLastSeatFixture(':memory:');
  const bookingService = createBookingService({
    repository,
    paymentGateway: createMockPaymentGateway(),
  });

  const results = await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      bookingService.book(`race-attendee-${index}`, {
        tierId: 'race-tier',
        quantity: 1,
      }).then(
        () => 'success',
        (error) => error.code,
      ),
    ),
  );

  const successes = results.filter((result) => result === 'success').length;
  const soldOut = results.filter((result) => result === 'SOLD_OUT').length;
  const tier = await repository.findTier('race-tier');

  assert.equal(successes, 1);
  assert.equal(soldOut, 49);
  assert.equal(tier.sold, 1);
  assert.ok(tier.sold <= tier.capacity);

  repository.close();
});

test('SQLite data survives closing and reopening the database', async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'craftlab-build-5-'));
  const dbPath = path.join(directory, 'persistence.sqlite');
  let restarted;

  try {
    const first = await createLastSeatFixture(dbPath);
    await first.insertTier({
      id: 'persistent-tier',
      eventId: 'race-event',
      name: 'Persistent',
      priceCents: 1000,
      capacity: 3,
      sold: 0,
    });
    first.close();

    restarted = createSqliteRepository({ dbPath });
    assert.equal((await restarted.findEvent('race-event'))?.title, 'Last Seat Race');
    assert.equal((await restarted.findTier('persistent-tier'))?.capacity, 3);
  } finally {
    restarted?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
