import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBookingService } from '../src/services/bookingService.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { createEventService } from '../src/services/eventService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { clientIpForRequest } from '../src/http/app.js';
import { createApp } from '../src/http/app.js';
import { safeInternalDestination } from '../public/js/safeReturnTo.js';

const TICKET_SECRET = 'phase1-ticket-secret';

async function bookingFixture({ gateway = createMockPaymentGateway(), capacity = 5 } = {}) {
  const repository = createSqliteRepository({ dbPath: ':memory:' });
  await repository.insertEvent({
    id: 'phase-event', organizerId: 'phase-organizer', title: 'Phase 1', city: 'Ikeja',
    startsAt: '2027-05-10T18:00:00Z', status: 'published',
  });
  await repository.insertTier({
    id: 'phase-tier', eventId: 'phase-event', name: 'General', priceCents: 1000,
    capacity, sold: 0,
  });
  const bookingService = createBookingService({ repository, paymentGateway: gateway, ticketSecret: TICKET_SECRET });
  return { repository, bookingService, gateway };
}

function deferredChargeGateway() {
  const base = createMockPaymentGateway();
  let announceStarted;
  let release;
  const started = new Promise((resolve) => { announceStarted = resolve; });
  const blocked = new Promise((resolve) => { release = resolve; });
  return {
    started,
    release,
    base,
    gateway: {
      async charge(details) {
        announceStarted();
        await blocked;
        return base.charge(details);
      },
      refund: (details) => base.refund(details),
    },
  };
}

test('concurrent cancellation releases a pending booking exactly once', async () => {
  const { repository, bookingService } = await bookingFixture({ capacity: 3 });
  try {
    const booking = await bookingService.book('cancel-maker', { tierId: 'phase-tier', quantity: 1 });
    await bookingService.book('other-maker', { tierId: 'phase-tier', quantity: 1 });
    const results = await Promise.allSettled([
      bookingService.cancel('cancel-maker', booking.reference),
      bookingService.cancel('cancel-maker', booking.reference),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
    assert.equal((await repository.findTier('phase-tier')).sold, 1);
    assert.equal((await repository.findBookingByReference(booking.reference)).status, 'cancelled');
  } finally {
    repository.close();
  }
});

test('concurrent bookings still reserve no more than the available capacity', async () => {
  const { repository, bookingService } = await bookingFixture({ capacity: 1 });
  try {
    const results = await Promise.all(Array.from({ length: 25 }, (_, index) =>
      bookingService.book(`parallel-maker-${index}`, { tierId: 'phase-tier', quantity: 1 })
        .then(() => 'booked', (error) => error.code)));
    assert.equal(results.filter((result) => result === 'booked').length, 1);
    assert.equal((await repository.findTier('phase-tier')).sold, 1);
  } finally {
    repository.close();
  }
});

test('cancellation cannot release inventory while payment is processing', async () => {
  const delayed = deferredChargeGateway();
  const { repository, bookingService } = await bookingFixture({ gateway: delayed.gateway, capacity: 2 });
  try {
    const booking = await bookingService.book('race-maker', { tierId: 'phase-tier', quantity: 1 });
    const payment = bookingService.pay('race-maker', booking.reference, { paymentToken: 'tok_success' });
    await delayed.started;
    await assert.rejects(bookingService.cancel('race-maker', booking.reference), /payment is being processed/i);
    delayed.release();
    const paid = await payment;
    assert.equal(paid.status, 'paid');
    assert.equal((await repository.findTier('phase-tier')).sold, 1);
    assert.equal((await repository.findBookingByReference(booking.reference)).status, 'paid');
  } finally {
    delayed.release();
    repository.close();
  }
});

test('concurrent payment attempts charge and transition a booking only once', async () => {
  const delayed = deferredChargeGateway();
  const { repository, bookingService } = await bookingFixture({ gateway: delayed.gateway });
  try {
    const booking = await bookingService.book('pay-maker', { tierId: 'phase-tier', quantity: 1 });
    const firstPayment = bookingService.pay('pay-maker', booking.reference, { paymentToken: 'tok_success' });
    await delayed.started;
    await assert.rejects(bookingService.pay('pay-maker', booking.reference, { paymentToken: 'tok_success' }), /already being processed/i);
    delayed.release();
    assert.equal((await firstPayment).status, 'paid');
    assert.equal(delayed.base.chargeCount, 1);
    assert.equal((await repository.findTier('phase-tier')).sold, 1);
  } finally {
    delayed.release();
    repository.close();
  }
});

test('concurrent paid-booking cancellations refund and release seats once', async () => {
  const { repository, bookingService, gateway } = await bookingFixture({ capacity: 2 });
  try {
    const booking = await bookingService.book('refund-maker', { tierId: 'phase-tier', quantity: 1 });
    await bookingService.pay('refund-maker', booking.reference, { paymentToken: 'tok_success' });
    const results = await Promise.allSettled([
      bookingService.cancel('refund-maker', booking.reference),
      bookingService.cancel('refund-maker', booking.reference),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(gateway.refundCount, 1);
    assert.equal((await repository.findTier('phase-tier')).sold, 0);
    assert.equal((await repository.findBookingByReference(booking.reference)).status, 'refunded');
  } finally {
    repository.close();
  }
});

test('staff assignments are scoped to one workshop', async () => {
  const repository = createSqliteRepository({ dbPath: ':memory:' });
  try {
    await repository.insertEvent({
      id: 'phase-event', organizerId: 'phase-organizer', title: 'Phase 1', city: 'Ikeja',
      startsAt: '2027-05-10T18:00:00Z', status: 'published',
    });
    await repository.insertEvent({
      id: 'other-event', organizerId: 'phase-organizer', title: 'Other', city: 'Yaba',
      startsAt: '2027-05-11T18:00:00Z', status: 'published',
    });
    await repository.insertTier({ id: 'phase-tier', eventId: 'phase-event', name: 'General', priceCents: 1000, capacity: 1, sold: 0 });
    await repository.insertUser({ id: 'assigned-staff', email: 'assigned@example.test', role: 'staff' });
    await repository.insertUser({ id: 'unassigned-staff', email: 'unassigned@example.test', role: 'staff' });
    const eventService = createEventService({ repository });
    await eventService.assignEventStaff('phase-organizer', 'phase-event', 'assigned-staff');
    const bookingService = createBookingService({ repository, paymentGateway: createMockPaymentGateway(), ticketSecret: TICKET_SECRET });
    const booking = await bookingService.book('ticket-maker', { tierId: 'phase-tier', quantity: 1 });
    const paid = await bookingService.pay('ticket-maker', booking.reference, { paymentToken: 'tok_success' });
    const checkinService = createCheckinService({ repository, ticketSecret: TICKET_SECRET });

    await assert.rejects(checkinService.checkIn(undefined, paid.ticketCode, 'unassigned-staff'), { code: 'FORBIDDEN' });
    await assert.rejects(checkinService.checkIn('other-event', paid.ticketCode, 'assigned-staff'), { code: 'INVALID' });
    await eventService.assignEventStaff('phase-organizer', 'other-event', 'assigned-staff');
    await assert.rejects(checkinService.checkIn('other-event', paid.ticketCode, 'assigned-staff'), { code: 'INVALID' });
    assert.equal((await checkinService.checkIn(undefined, paid.ticketCode, 'assigned-staff')).admitted, true);
    await eventService.removeEventStaff('phase-organizer', 'phase-event', 'assigned-staff');
    assert.equal(await repository.isStaffAssignedToEvent('phase-event', 'assigned-staff'), false);
  } finally {
    repository.close();
  }
});

test('X-Forwarded-For is ignored unless the socket peer is a configured proxy', () => {
  const request = { socket: { remoteAddress: '203.0.113.10' }, headers: { 'x-forwarded-for': '198.51.100.4' } };
  assert.equal(clientIpForRequest(request), '203.0.113.10');
  const proxied = {
    socket: { remoteAddress: '10.0.0.2' },
    headers: { 'x-forwarded-for': '198.51.100.4, 10.0.0.1' },
  };
  assert.equal(clientIpForRequest(proxied, ['10.0.0.1', '10.0.0.2']), '198.51.100.4');
  assert.equal(clientIpForRequest(proxied, ['10.0.0.2']), '10.0.0.1');
});

test('login throttling cannot be bypassed with spoofed X-Forwarded-For values', async () => {
  const app = createApp({ tokenSecret: 'phase1-test-secret', trustedProxyIps: [] });
  const baseUrl = await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${app.server.address().port}`));
  });
  try {
    // The server's default limiter permits ten requests. The endpoint must use
    // one socket identity for every forged header value.
    const responses = await Promise.all(Array.from({ length: 11 }, (_, index) => fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `192.0.2.${index + 1}` },
      body: JSON.stringify({ email: 'nobody@example.test', password: 'bad-password' }),
    })));
    assert.equal(responses.filter((response) => response.status === 429).length, 1);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    app.repository.close();
  }
});

test('login return destinations allow only same-origin internal paths', () => {
  const origin = 'https://craftlab.example';
  assert.equal(safeInternalDestination('/tickets.html?from=checkout#passes', origin), '/tickets.html?from=checkout#passes');
  for (const value of ['https://evil.example/path', '//evil.example/path', '/\\evil.example/path', '/\\\\evil.example/path', 'javascript:alert(1)', 'tickets.html']) {
    assert.equal(safeInternalDestination(value, origin), null, value);
  }
});
