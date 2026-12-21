import assert from 'node:assert/strict';
import test from 'node:test';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway, SUCCESS_TOKEN, DECLINED_TOKEN } from '../src/lib/mockPaymentGateway.js';
import { verifyTicketToken } from '../src/lib/ticketToken.js';

const NOW = new Date('2032-01-01T12:00:00.000Z');
const secret = 'waitlist-lifecycle-ticket-secret';
async function fixture(makeRepository) {
  const repository = makeRepository();
  await repository.insertEvent({ id: 'event', organizerId: 'org', title: 'Event', city: 'Lagos', venue: 'Studio', startsAt: '2032-02-01T12:00:00.000Z', status: 'published' });
  await repository.insertTier({ id: 'tier', eventId: 'event', name: 'General', priceCents: 2000, capacity: 3, sold: 3 });
  const clock = { value: new Date(NOW) };
  const waitlist = createWaitlistService({ repository, now: () => new Date(clock.value) });
  const gateway = createMockPaymentGateway();
  const booking = createBookingService({ repository, paymentGateway: gateway, ticketSecret: secret, now: () => new Date(clock.value), onSeatsReleased: (tierId) => waitlist.offerNext(tierId) });
  return { repository, waitlist, booking, gateway, clock };
}

for (const [name, makeRepository] of [['SQLite', () => createSqliteRepository({ dbPath: ':memory:' })], ['memory', () => createMemoryRepository()]]) {
  test(`${name}: offer reserves full seats, acceptance converts once, recovery/payment/ticket work`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('maker', 'tier', 2);
      const entry = (await f.waitlist.listMine('maker'))[0];
      await f.repository.releaseSeats('tier', 2);
      assert.equal((await f.waitlist.offerNext('tier')).status, 'offered');
      assert.equal((await f.repository.findTier('tier')).sold, 3);
      const accepted = await f.waitlist.accept('maker', entry.id);
      assert.equal(accepted.status, 'pending');
      assert.equal((await f.repository.findTier('tier')).sold, 3);
      assert.equal((await f.waitlist.accept('maker', entry.id)).reference, accepted.reference);
      await assert.rejects(f.booking.pay('maker', accepted.reference, { paymentToken: DECLINED_TOKEN }));
      assert.equal((await f.repository.findTier('tier')).sold, 3);
      const paid = await f.booking.pay('maker', accepted.reference, { paymentToken: SUCCESS_TOKEN });
      assert.equal(paid.status, 'paid');
      assert.equal(verifyTicketToken(paid.ticketCode, { secret, now: new Date(f.clock.value) }).bookingReference, accepted.reference);
      assert.equal(f.gateway.chargeCount, 1);
    } finally { f.repository.close(); }
  });

  test(`${name}: acceptance at offer expiry releases once and advances FIFO`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('first', 'tier', 1);
      f.clock.value = new Date(NOW.getTime() + 1);
      await f.waitlist.join('second', 'tier', 1);
      await f.repository.releaseSeats('tier', 2);
      const first = (await f.waitlist.listMine('first'))[0];
      const second = (await f.waitlist.listMine('second'))[0];
      await f.waitlist.offerNext('tier');
      f.clock.value = new Date(NOW.getTime() + 1 + 15 * 60 * 1000);
      await assert.rejects(f.waitlist.accept('first', first.id));
      assert.equal((await f.repository.findWaitlistEntry(first.id)).status, 'expired');
      assert.equal((await f.repository.findTier('tier')).sold, 2);
      assert.equal((await f.repository.findWaitlistEntry(second.id)).status, 'offered');
    } finally { f.repository.close(); }
  });

  test(`${name}: concurrent/repeated acceptance returns one booking and reserves no seats twice`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('maker', 'tier', 2);
      const entry = (await f.waitlist.listMine('maker'))[0];
      await f.repository.releaseSeats('tier', 2);
      await f.waitlist.offerNext('tier');
      const results = await Promise.all([f.waitlist.accept('maker', entry.id), f.waitlist.accept('maker', entry.id)]);
      assert.equal(results[0].reference, results[1].reference);
      assert.equal((await f.repository.findTier('tier')).sold, 3);
      assert.equal((await f.repository.listPendingBookings()).length, 1);
    } finally { f.repository.close(); }
  });

  test(`${name}: offered cancellation releases once and reconciliation offers the next waiter`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('first', 'tier', 1);
      await f.waitlist.join('second', 'tier', 1);
      await f.repository.releaseSeats('tier', 2);
      const first = (await f.waitlist.listMine('first'))[0];
      const second = (await f.waitlist.listMine('second'))[0];
      await f.waitlist.offerNext('tier');
      await f.waitlist.cancel('first', first.id);
      assert.equal((await f.repository.findTier('tier')).sold, 2);
      assert.equal((await f.repository.findWaitlistEntry(second.id)).status, 'offered');
      await f.waitlist.reconcileQueues();
      assert.equal((await f.repository.findTier('tier')).sold, 2);
    } finally { f.repository.close(); }
  });

  test(`${name}: concurrent offer attempts reserve one entry once`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('maker', 'tier', 1);
      await f.repository.releaseSeats('tier', 1);
      const results = await Promise.all([f.waitlist.offerNext('tier'), f.waitlist.offerNext('tier')]);
      assert.equal(results.filter(Boolean).length, 1);
      assert.equal((await f.repository.findTier('tier')).sold, 3);
    } finally { f.repository.close(); }
  });

  test(`${name}: direct booking and waitlist offer cannot both claim the final seat`, async () => {
    const f = await fixture(makeRepository);
    try {
      await f.waitlist.join('waiter', 'tier', 1);
      await f.repository.releaseSeats('tier', 1);
      const outcomes = await Promise.all([
        f.waitlist.offerNext('tier').then(Boolean),
        f.repository.reserveSeats('tier', 1),
      ]);
      assert.equal(outcomes.filter(Boolean).length, 1);
      assert.equal((await f.repository.findTier('tier')).sold, 3);
    } finally { f.repository.close(); }
  });
}

test('SQLite FIFO uses id as a deterministic tie-breaker for identical created_at values', async () => {
  const repository = createSqliteRepository({ dbPath: ':memory:' });
  try {
    await repository.insertEvent({ id: 'event', organizerId: 'org', title: 'Event', city: 'Lagos', startsAt: '2032-02-01T12:00:00Z', status: 'published' });
    await repository.insertTier({ id: 'tier', eventId: 'event', name: 'General', priceCents: 100, capacity: 1, sold: 1 });
    await repository.insertWaitlistEntry({ id: 'z-entry', tierId: 'tier', eventId: 'event', userId: 'user-z', quantity: 1, createdAt: NOW.toISOString() });
    await repository.insertWaitlistEntry({ id: 'a-entry', tierId: 'tier', eventId: 'event', userId: 'user-a', quantity: 1, createdAt: NOW.toISOString() });
    assert.deepEqual((await repository.listWaitlistForTier('tier')).map((entry) => entry.id), ['a-entry', 'z-entry']);
  } finally { repository.close(); }
});
