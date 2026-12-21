import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';
import { hashPassword } from '../src/lib/password.js';

describe('Build 9 signed tickets and check-in', () => {
  let app;
  let baseUrl;
  let organizerToken;
  let attendeeToken;
  let staffToken;
  let eventId;
  let tierId;
  let bookingReference;
  let ticketCode;

  before(async () => {
    app = createApp({
      tokenSecret: 'build9-login-secret',
      ticketSecret: 'build9-ticket-secret',
      demoPaymentsEnabled: true,
    });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;

    async function provision(email, role) {
      await app.repository.insertUser({
        id: `build9-${role}-${email}`,
        email,
        name: role,
        role,
        passwordHash: await hashPassword('password1'),
        createdAt: new Date().toISOString(),
      });
      const response = await request('/api/auth/login', {
        method: 'POST',
        body: { email, password: 'password1' },
      });
      assert.equal(response.status, 200);
      return response.body.token;
    }

    async function request(path, { method = 'GET', token, body } = {}) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json() };
    }

    organizerToken = await provision('build9-organizer@example.com', 'organizer');
    attendeeToken = await provision('build9-attendee@example.com', 'attendee');
    staffToken = await provision('build9-staff@example.com', 'staff');

    const created = await request('/api/events', {
      method: 'POST',
      token: organizerToken,
      body: {
        title: 'Build 9 Event',
        city: 'Lagos',
        venue: 'CraftLab',
        startsAt: '2027-03-10T18:00:00Z',
      },
    });
    eventId = created.body.id;
    const assignment = await request(`/api/events/${eventId}/staff`, {
      method: 'POST', token: organizerToken,
      body: { staffUserId: 'build9-staff-build9-staff@example.com' },
    });
    assert.equal(assignment.status, 201);
    const tier = await request(`/api/events/${eventId}/tiers`, {
      method: 'POST',
      token: organizerToken,
      body: { name: 'General', priceCents: 1000, capacity: 10 },
    });
    tierId = tier.body.id;
    await request(`/api/events/${eventId}/publish`, {
      method: 'POST',
      token: organizerToken,
    });
    const booking = await request('/api/bookings', {
      method: 'POST',
      token: attendeeToken,
      body: { tierId: tier.body.id, quantity: 1 },
    });
    bookingReference = booking.body.reference;
    const paid = await request(`/api/bookings/${bookingReference}/pay`, {
      method: 'POST',
      token: attendeeToken,
      body: { paymentToken: 'tok_success' },
    });
    ticketCode = paid.body.ticketCode;
  });

  after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
  });

  async function checkin(token, code, event = eventId) {
    const response = await fetch(`${baseUrl}/api/checkin`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code, eventId: event }),
    });
    return { status: response.status, body: await response.json() };
  }

  it('creates a signed, personal-data-free ticket token', () => {
    const token = signTicketToken(bookingReference, {
      secret: 'build9-ticket-secret',
      now: new Date('2027-01-01T00:00:00Z'),
    });
    const payload = verifyTicketToken(token, {
      secret: 'build9-ticket-secret',
    });
    assert.equal(payload.bookingReference, bookingReference);
    assert.equal(Object.hasOwn(payload, 'name'), false);
    assert.equal(Object.hasOwn(payload, 'email'), false);
  });

  it('lets the workshop organizer inspect its staff assignments', async () => {
    const assignedResponse = await fetch(`${baseUrl}/api/events/${eventId}/staff`, {
      headers: { authorization: `Bearer ${organizerToken}` },
    });
    assert.equal(assignedResponse.status, 200);
    const assigned = await assignedResponse.json();
    assert.deepEqual(assigned.map(({ id }) => id), ['build9-staff-build9-staff@example.com']);
    const attendeeResponse = await fetch(`${baseUrl}/api/events/${eventId}/staff`, {
      headers: { authorization: `Bearer ${attendeeToken}` },
    });
    assert.equal(attendeeResponse.status, 403);
  });

  it('rejects forged, wrong-event and wrong-role scans', async () => {
    const forged = `${ticketCode.slice(0, -1)}x`;
    assert.equal((await checkin(staffToken, forged)).body.error.code, 'INVALID');

    const wrongEvent = await checkin(staffToken, ticketCode, 'event-from-another-room');
    assert.equal(wrongEvent.status, 400);
    assert.equal(wrongEvent.body.error.code, 'INVALID');

    const wrongRole = await checkin(attendeeToken, ticketCode);
    assert.equal(wrongRole.status, 403);
    assert.equal(wrongRole.body.error.code, 'FORBIDDEN');
  });

  it('admits exactly once and rejects a repeated scan', async () => {
    const first = await checkin(staffToken, ticketCode);
    assert.equal(first.status, 200);
    assert.equal(first.body.admitted, true);

    const second = await checkin(staffToken, ticketCode);
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'DUPLICATE');
    assert.equal(typeof second.body.error.details.checkedAt, 'string');
  });

  it('allows only one of simultaneous scans', async () => {
    await app.repository.insertBooking({
      id: 'build9-simultaneous',
      reference: 'WK-SIMULTANEOUS',
      userId: 'build9-attendee-build9-attendee@example.com',
      eventId,
      tierId,
      quantity: 1,
      amountCents: 1000,
      status: 'paid',
      createdAt: new Date().toISOString(),
      paidAt: new Date().toISOString(),
    });
    const another = signTicketToken('WK-SIMULTANEOUS', {
      secret: 'build9-ticket-secret',
    });
    const responses = await Promise.all([
      checkin(staffToken, another),
      checkin(staffToken, another),
      checkin(staffToken, another),
    ]);
    assert.equal(responses.filter((response) => response.status === 200).length, 1);
    assert.equal(responses.filter((response) => response.status === 409).length, 2);
  });

  it('rejects a cancelled or refunded booking code', async () => {
    await app.repository.insertBooking({
      id: 'build9-cancelled',
      reference: 'WK-CANCELLED',
      userId: 'build9-attendee-build9-attendee@example.com',
      eventId,
      tierId,
      quantity: 1,
      amountCents: 1000,
      status: 'cancelled',
      createdAt: new Date().toISOString(),
      paidAt: new Date().toISOString(),
      cancelledAt: new Date().toISOString(),
    });
    const code = signTicketToken('WK-CANCELLED', { secret: 'build9-ticket-secret' });
    const response = await checkin(staffToken, code);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'INVALID');
  });

  it('supports joining, offering and cancelling a SQLite waitlist entry', async () => {
    await app.repository.insertTier({
      id: 'build9-soldout-tier',
      eventId,
      name: 'Sold Out',
      priceCents: 1000,
      capacity: 1,
      sold: 1,
    });
    const joined = await app.waitlistService.join(
      'build9-attendee-build9-attendee@example.com',
      'build9-soldout-tier',
      1,
    );
    assert.equal(joined.status, 'waiting');

    // Model a seat becoming available after the customer joined. Offers now
    // reserve their full requested quantity when issued.
    await app.repository.releaseSeats('build9-soldout-tier', 1);

    const offered = await app.waitlistService.offerNext('build9-soldout-tier');
    assert.equal(offered.status, 'offered');
    assert.equal(typeof offered.expiresAt, 'string');

    const cancelled = await app.waitlistService.cancel(
      'build9-attendee-build9-attendee@example.com',
      joined.id,
    );
    assert.equal(cancelled.status, 'cancelled');
  });
});
