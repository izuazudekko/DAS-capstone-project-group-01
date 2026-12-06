import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';

describe('Build 4 API integration', () => {
  let app;
  let baseUrl;

  before(async () => {
    app = createApp();
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      app.server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  async function request(path, { method = 'GET', userId, body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(userId ? { 'x-user-id': userId } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }

  it('creates, publishes, searches, books, pays and cancels through HTTP', async () => {
    const created = await request('/api/events', {
      method: 'POST',
      userId: 'organizer-1',
      body: {
        title: 'Lagos Makers Night',
        city: 'Lagos',
        venue: 'CraftLab Studio',
        startsAt: '2027-02-10T18:00:00Z',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.status, 'draft');

    const tier = await request(`/api/events/${created.body.id}/tiers`, {
      method: 'POST',
      userId: 'organizer-1',
      body: { name: 'General', priceCents: 2500, capacity: 5 },
    });
    assert.equal(tier.status, 201);
    assert.equal(tier.body.seatsLeft, 5);

    const published = await request(`/api/events/${created.body.id}/publish`, {
      method: 'POST',
      userId: 'organizer-1',
    });
    assert.equal(published.status, 200);
    assert.equal(published.body.status, 'published');

    const search = await request('/api/events?city=lagos&maxPriceCents=3000&onlyAvailable=true');
    assert.equal(search.status, 200);
    assert.equal(search.body.total, 1);
    assert.equal(search.body.events[0].id, created.body.id);

    const paidBooking = await request('/api/bookings', {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tier.body.id, quantity: 2 },
    });
    assert.equal(paidBooking.status, 201);
    assert.equal(paidBooking.body.status, 'pending');
    assert.equal(paidBooking.body.amountCents, 5000);

    const paid = await request(`/api/bookings/${paidBooking.body.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.status, 'paid');
    assert.equal(app.paymentGateway.chargeCount, 1);

    const paidAgain = await request(`/api/bookings/${paidBooking.body.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(paidAgain.status, 409);
    assert.equal(paidAgain.body.error.code, 'INVALID_TRANSITION');
    assert.equal(app.paymentGateway.chargeCount, 1);

    const retryableBooking = await request('/api/bookings', {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tier.body.id, quantity: 1 },
    });
    assert.equal(retryableBooking.status, 201);

    const declined = await request(`/api/bookings/${retryableBooking.body.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { paymentToken: 'tok_declined' },
    });
    assert.equal(declined.status, 402);
    assert.equal(declined.body.error.code, 'PAYMENT_DECLINED');
    assert.equal(app.paymentGateway.chargeCount, 1);
    assert.equal(
      (await app.bookingService.getBooking('attendee-1', retryableBooking.body.reference)).status,
      'pending',
    );

    const retriedPayment = await request(`/api/bookings/${retryableBooking.body.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(retriedPayment.status, 200);
    assert.equal(retriedPayment.body.status, 'paid');

    const paidCancellation = await request(`/api/bookings/${retryableBooking.body.reference}/cancel`, {
      method: 'POST',
      userId: 'attendee-1',
    });
    assert.equal(paidCancellation.status, 409);
    assert.equal(paidCancellation.body.error.code, 'INVALID_STATE');

    const unpaidBooking = await request('/api/bookings', {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tier.body.id, quantity: 1 },
    });
    assert.equal(unpaidBooking.status, 201);

    const cancelled = await request(`/api/bookings/${unpaidBooking.body.reference}/cancel`, {
      method: 'POST',
      userId: 'attendee-1',
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'cancelled');

    const nonOwner = await request(`/api/bookings/${paidBooking.body.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-2',
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(nonOwner.status, 403);
    assert.equal(nonOwner.body.error.code, 'FORBIDDEN');
  });

  it('returns a consistent error response when x-user-id is missing', async () => {
    const response = await request('/api/events', {
      method: 'POST',
      body: { title: 'Missing owner', city: 'Lagos', startsAt: '2027-02-10T18:00:00Z' },
    });
    assert.equal(response.status, 401);
    assert.deepEqual(Object.keys(response.body.error).sort(), ['code', 'message']);
    assert.equal(response.body.error.code, 'UNAUTHENTICATED');
  });
});
