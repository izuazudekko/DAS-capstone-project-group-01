import assert from 'node:assert/strict';
import test from 'node:test';
import { createBookingService } from '../src/services/bookingService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

const NOW = new Date('2030-01-01T12:00:00.000Z');
const SECRET = 'refund-integration-secret';

async function setup(repository, startsAt) {
  await repository.insertEvent({ id: 'event', organizerId: 'organizer', title: 'Test', city: 'Lagos', venue: 'Studio', startsAt, status: 'published' });
  await repository.insertTier({ id: 'tier', eventId: 'event', name: 'General', priceCents: 10001, capacity: 8, sold: 0 });
  const refundCalls = [];
  const gateway = {
    async charge() { return { status: 'succeeded', chargeId: 'charge-1' }; },
    async refund(details) { refundCalls.push(details); return { status: 'succeeded', refundId: `refund-${refundCalls.length}` }; },
  };
  const bookingService = createBookingService({ repository, paymentGateway: gateway, ticketSecret: SECRET, now: () => new Date(NOW) });
  const booking = await bookingService.book('maker', { tierId: 'tier', quantity: 3 });
  await bookingService.pay('maker', booking.reference, { paymentToken: 'accepted' });
  return { bookingService, booking, refundCalls };
}

for (const [name, makeRepository] of [
  ['SQLite', () => createSqliteRepository({ dbPath: ':memory:' })],
  ['memory', () => createMemoryRepository()],
]) {
  test(`${name}: 75% paid cancellation sends exactly 75% of the original amount`, async () => {
    const repository = makeRepository();
    try {
      const { bookingService, booking, refundCalls } = await setup(repository, new Date(NOW.getTime() + 5 * 86400000).toISOString());
      await bookingService.cancel('maker', booking.reference);
      assert.equal(booking.amountCents, 30003);
      assert.equal(refundCalls.length, 1);
      assert.equal(refundCalls[0].amountCents, 22502);
    } finally { repository.close(); }
  });

  test(`${name}: zero-refund cancellation skips gateway, cancels and releases seats once`, async () => {
    const repository = makeRepository();
    try {
      const { bookingService, booking, refundCalls } = await setup(repository, new Date(NOW.getTime() + 12 * 60 * 60 * 1000).toISOString());
      assert.equal((await repository.findTier('tier')).sold, 3);
      const cancelled = await bookingService.cancel('maker', booking.reference);
      assert.equal(cancelled.status, 'cancelled');
      assert.equal(refundCalls.length, 0);
      assert.equal((await repository.findTier('tier')).sold, 0);
      await assert.rejects(bookingService.cancel('maker', booking.reference));
      assert.equal(refundCalls.length, 0);
      assert.equal((await repository.findTier('tier')).sold, 0);
      assert.equal((await repository.findBookingByReference(booking.reference)).status, 'cancelled');
    } finally { repository.close(); }
  });
}
