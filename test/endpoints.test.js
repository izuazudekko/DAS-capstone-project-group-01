import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';
import { hashPassword } from '../src/lib/password.js';

describe('Build 9 HTTP endpoint audit', () => {
  let app;
  let baseUrl;
  let attendeeToken;
  let organizerToken;

  before(async () => {
    app = createApp({
      tokenSecret: 'endpoint-login-secret',
      ticketSecret: 'endpoint-ticket-secret',
      demoPaymentsEnabled: true,
    });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;

    async function provision(email, role) {
      await app.repository.insertUser({
        id: `endpoint-${role}`,
        email,
        role,
        name: role,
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

    attendeeToken = await provision('endpoint-attendee@example.com', 'attendee');
    organizerToken = await provision('endpoint-organizer@example.com', 'organizer');
  });

  after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
  });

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

  it('serves health, OpenAPI, public events, static pages and security headers', async () => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.match(health.headers.get('content-security-policy'), /script-src 'self'/);

    const openapi = await request('/openapi.json');
    assert.equal(openapi.status, 200);
    assert.equal(openapi.body.openapi, '3.1.0');

    const events = await request('/api/events');
    assert.equal(events.status, 200);
    assert.equal(Array.isArray(events.body.events), true);
    const cities = await request('/api/events/cities');
    assert.equal(cities.status, 200);
    assert.equal(Array.isArray(cities.body), true);

    for (const path of ['/login.html', '/tickets.html', '/organizer.html', '/checkin.html', '/styles.css']) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 200, path);
    }
  });

  it('protects all bearer-authenticated endpoints', async () => {
    const checks = [
      ['/api/auth/me', 'GET'],
      ['/api/events', 'POST'],
      ['/api/events/mine', 'GET'],
      ['/api/bookings', 'POST'],
      ['/api/bookings', 'GET'],
      ['/api/checkin', 'POST'],
      ['/api/waitlist', 'GET'],
    ];
    for (const [path, method] of checks) {
      const response = await request(path, { method, body: method === 'POST' ? {} : undefined });
      assert.equal(response.status, method === 'GET' ? 401 : 401, `${method} ${path}`);
      assert.equal(response.body.error.code, 'UNAUTHENTICATED');
    }
  });

  it('creates, tiers, publishes, books, pays and lists a live event', async () => {
    const event = await request('/api/events', {
      method: 'POST',
      token: organizerToken,
      body: {
        title: 'Endpoint Event',
        city: 'Lagos',
        venue: 'Audit Hall',
        description: 'Introductory ceramics and hand-building workshop.',
        startsAt: '2027-05-10T18:00:00Z',
      },
    });
    assert.equal(event.status, 201);

    const tier = await request(`/api/events/${event.body.id}/tiers`, {
      method: 'POST',
      token: organizerToken,
      body: { name: 'General', priceCents: 2500, capacity: 3 },
    });
    assert.equal(tier.status, 201);

    const published = await request(`/api/events/${event.body.id}/publish`, {
      method: 'POST',
      token: organizerToken,
    });
    assert.equal(published.status, 200);

    const publicEvent = await request(`/api/events/${event.body.id}`);
    assert.equal(publicEvent.status, 200);
    assert.equal(publicEvent.body.description, 'Introductory ceramics and hand-building workshop.');
    assert.equal(publicEvent.body.organizer.name, 'organizer');

    const booking = await request('/api/bookings', {
      method: 'POST',
      token: attendeeToken,
      body: { tierId: tier.body.id, quantity: 1 },
    });
    assert.equal(booking.status, 201);

    const paid = await request(`/api/bookings/${booking.body.reference}/pay`, {
      method: 'POST',
      token: attendeeToken,
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(paid.status, 200);
    assert.equal(typeof paid.body.ticketCode, 'string');

    const mine = await request('/api/bookings', { token: attendeeToken });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.length, 1);

    const getOne = await request(`/api/bookings/${booking.body.reference}`, { token: attendeeToken });
    assert.equal(getOne.status, 200);
  });

  it('supports waitlist join, list and cancel endpoints', async () => {
    const created = await app.repository.insertEvent({
      id: 'endpoint-waitlist-event',
      organizerId: 'endpoint-organizer',
      title: 'Waitlist Event',
      city: 'Abuja',
      venue: 'Audit Studio',
      startsAt: '2027-06-10T18:00:00Z',
      status: 'published',
    });
    const tier = await app.repository.insertTier({
      id: 'endpoint-soldout-tier',
      eventId: created.id,
      name: 'Sold Out',
      priceCents: 1000,
      capacity: 1,
      sold: 1,
    });
    const joined = await request(`/api/ticket-tiers/${tier.id}/waitlist`, {
      method: 'POST',
      token: attendeeToken,
      body: { quantity: 1 },
    });
    assert.equal(joined.status, 201);

    const mine = await request('/api/waitlist', { token: attendeeToken });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.length, 1);

    const cancelled = await request(`/api/waitlist/${joined.body.id}/cancel`, {
      method: 'POST',
      token: attendeeToken,
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'cancelled');
  });

  it('returns 404 for unknown API routes', async () => {
    const response = await request('/api/does-not-exist');
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'NOT_FOUND');
  });
});
