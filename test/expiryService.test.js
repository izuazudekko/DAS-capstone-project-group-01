
import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpiryService } from '../src/services/expiryService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

test('does not expire a booking before 15 minutes', async () => {
  const repository = createMemoryRepository();

  await repository.insertTier({
    id: 'tier-1',
    capacity: 10,
    sold: 1,
  });

  await repository.insertBooking({
    reference: 'WK-TEST-0001',
    tierId: 'tier-1',
    quantity: 1,
    status: 'pending',
    createdAt: '2026-12-11T10:00:00.000Z',
  });

  const service = createExpiryService({
    repository,
    now: () => new Date('2026-12-11T10:14:59.999Z'),
  });

  const expired = await service.expireUnpaidBookings();

  assert.equal(expired.length, 0);
  assert.equal((await repository.findBookingByReference('WK-TEST-0001')).status, 'pending');
  assert.equal((await repository.findTier('tier-1')).sold, 1);
});

test('expires a booking exactly at 15 minutes and returns its seats', async () => {
  const repository = createMemoryRepository();

  await repository.insertTier({
    id: 'tier-1',
    capacity: 10,
    sold: 1,
  });

  await repository.insertBooking({
    reference: 'WK-TEST-0002',
    tierId: 'tier-1',
    quantity: 1,
    status: 'pending',
    createdAt: '2026-12-11T10:00:00.000Z',
  });

  const service = createExpiryService({
    repository,
    now: () => new Date('2026-12-11T10:15:00.000Z'),
  });

  const expired = await service.expireUnpaidBookings();

  assert.equal(expired.length, 1);
  assert.equal(expired[0].status, 'cancelled');
  assert.equal(expired[0].cancelledAt, '2026-12-11T10:15:00.000Z');
  assert.equal((await repository.findTier('tier-1')).sold, 0);
});

test('does not expire the same booking twice', async () => {
  const repository = createMemoryRepository();

  await repository.insertTier({
    id: 'tier-1',
    capacity: 10,
    sold: 1,
  });

  await repository.insertBooking({
    reference: 'WK-TEST-0003',
    tierId: 'tier-1',
    quantity: 1,
    status: 'pending',
    createdAt: '2026-12-11T10:00:00.000Z',
  });

  const service = createExpiryService({
    repository,
    now: () => new Date('2026-12-11T10:16:00.000Z'),
  });

  const firstRun = await service.expireUnpaidBookings();
  const secondRun = await service.expireUnpaidBookings();

  assert.equal(firstRun.length, 1);
  assert.equal(secondRun.length, 0);
  assert.equal((await repository.findTier('tier-1')).sold, 0);
});

test('ignores bookings with invalid creation dates', async () => {
  const repository = createMemoryRepository();

  await repository.insertTier({
    id: 'tier-1',
    capacity: 10,
    sold: 1,
  });

  await repository.insertBooking({
    reference: 'WK-TEST-0004',
    tierId: 'tier-1',
    quantity: 1,
    status: 'pending',
    createdAt: 'not-a-valid-date',
  });

  const service = createExpiryService({
    repository,
    now: () => new Date('2026-12-11T10:30:00.000Z'),
  });

  const expired = await service.expireUnpaidBookings();

  assert.equal(expired.length, 0);
  assert.equal(
    (await repository.findBookingByReference('WK-TEST-0004')).status,
    'pending',
  );
  assert.equal((await repository.findTier('tier-1')).sold, 1);
});
