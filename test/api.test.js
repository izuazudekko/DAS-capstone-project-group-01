import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';
import { hashPassword } from '../src/lib/password.js';
import { signToken } from '../src/lib/token.js';

describe('Build 7 API integration', () => {
  let app;
  let baseUrl;

  before(async () => {
    app = createApp({ tokenSecret: 'build7-integration-secret', demoPaymentsEnabled: true });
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

  async function signup(email, password, role) {
    return request('/api/auth/signup', {
      method: 'POST',
      body: { email, password, role },
    });
  }

  async function provisionOrganizer(email, password = 'password1') {
    await app.repository.insertUser({
      id: `test-organizer-${email}`,
      email,
      name: null,
      role: 'organizer',
      passwordHash: await hashPassword(password),
      createdAt: new Date().toISOString(),
    });
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'organizer');
    return login;
  }

  it('signs up, logs in, creates and publishes, books and cancels', async () => {
    const publicOrganizer = await signup('public-organizer@example.com', 'password1', 'organizer');
    assert.equal(publicOrganizer.status, 400);
    assert.equal(publicOrganizer.body.error.code, 'VALIDATION');

    const organizer = await provisionOrganizer('organizer@example.com');

    const attendee = await signup('attendee@example.com', 'password1', 'attendee');
    assert.equal(attendee.status, 201);
    assert.equal(attendee.body.user.role, 'attendee');
    const duplicate = await signup('attendee@example.com', 'password1', 'attendee');
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'EMAIL_TAKEN');
    const currentUser = await request('/api/auth/me', { token: attendee.body.token });
    assert.equal(currentUser.status, 200);
    assert.equal(currentUser.body.id, attendee.body.user.id);
    assert.equal(Object.hasOwn(currentUser.body, 'passwordHash'), false);

    const badLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'attendee@example.com', password: 'wrongpass' },
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.body.error.code, 'INVALID_CREDENTIALS');

    const unknownLogin = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'unknown@example.com', password: 'password1' },
    });
    assert.equal(unknownLogin.status, 401);
    assert.equal(unknownLogin.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(unknownLogin.body.error.message, badLogin.body.error.message);

    const created = await request('/api/events', {
      method: 'POST',
      token: organizer.body.token,
      body: { title: 'Lagos Makers Night', city: 'Lagos', venue: 'CraftLab Studio', startsAt: '2027-02-10T18:00:00Z' },
    });
    assert.equal(created.status, 201);
    const tier = await request(`/api/events/${created.body.id}/tiers`, {
      method: 'POST',
      token: organizer.body.token,
      body: { name: 'General', priceCents: 2500, capacity: 5 },
    });
    assert.equal(tier.status, 201);
    const published = await request(`/api/events/${created.body.id}/publish`, {
      method: 'POST',
      token: organizer.body.token,
    });
    assert.equal(published.status, 200);

    const booking = await request('/api/bookings', {
      method: 'POST',
      token: attendee.body.token,
      body: { tierId: tier.body.id, quantity: 2 },
    });
    assert.equal(booking.status, 201);
    assert.match(booking.body.reference, /^WK-/);
    assert.equal(booking.body.status, 'pending');
    const paid = await request(`/api/bookings/${booking.body.reference}/pay`, {
      method: 'POST',
      token: attendee.body.token,
      body: { paymentToken: 'tok_success' },
    });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.status, 'paid');
    const cancelled = await request(`/api/bookings/${booking.body.reference}/cancel`, {
      method: 'POST',
      token: attendee.body.token,
    });

    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, 'refunded');
    assert.equal(app.paymentGateway.refundCount, 1);

    const cancelledAgain = await request(`/api/bookings/${booking.body.reference}/cancel`, {
      method: 'POST',
      token: attendee.body.token,
    });

    assert.equal(cancelledAgain.status, 409);
    assert.equal(app.paymentGateway.refundCount, 1);

    const retryBooking = await request('/api/bookings', {
      method: 'POST',
      token: attendee.body.token,
      body: { tierId: tier.body.id, quantity: 1 },
    });
    const declined = await request(`/api/bookings/${retryBooking.body.reference}/pay`, {
      method: 'POST',
      token: attendee.body.token,
      body: { paymentToken: 'tok_declined' },
    });
    assert.equal(declined.status, 402);
    assert.equal(declined.body.error.code, 'PAYMENT_DECLINED');

    const pending = await request(`/api/bookings/${retryBooking.body.reference}`, {
      token: attendee.body.token,
    });
    assert.equal(pending.status, 200);
    assert.equal(pending.body.status, 'pending');

    const retriedPayment = await request(`/api/bookings/${retryBooking.body.reference}/pay`, {
      method: 'POST', token: attendee.body.token, body: { paymentToken: 'tok_success' },
    });
    assert.equal(retriedPayment.status, 200);
    assert.equal(retriedPayment.body.status, 'paid');
    assert.equal(typeof retriedPayment.body.ticketCode, 'string');

    const mine = await request('/api/bookings', { token: attendee.body.token });
    assert.equal(mine.status, 200);
    assert.equal(mine.body.length, 2);
  });

  it('rejects missing, edited, expired and wrong-algorithm tokens', async () => {
    const missing = await request('/api/events', {
      method: 'POST',
      body: { title: 'No auth', city: 'Lagos', startsAt: '2027-02-10T18:00:00Z' },
    });
    assert.equal(missing.status, 401);
    assert.equal(missing.body.error.code, 'UNAUTHENTICATED');
    const malformed = await request('/api/bookings', { token: 'not-a-token' });
    assert.equal(malformed.status, 401);
    assert.equal(malformed.body.error.code, 'UNAUTHENTICATED');

    const user = await signup('bad-token@example.com', 'password1', 'attendee');
    const edited = `${user.body.token.slice(0, -1)}x`;
    const editedResponse = await request('/api/bookings', { token: edited });
    assert.equal(editedResponse.status, 401);

    const expired = signToken({ sub: user.body.user.id, role: 'attendee' }, {
      secret: 'build7-integration-secret',
      now: new Date(Date.now() - 7200 * 1000),
      ttlSeconds: 60,
    });
    const expiredResponse = await request('/api/bookings', { token: expired });
    assert.equal(expiredResponse.status, 401);

    const parts = user.body.token.split('.');
    const badHeader = Buffer.from(JSON.stringify({ alg: 'HS512', typ: 'JWT' })).toString('base64url');
    const badAlgorithm = await request('/api/bookings', { token: `${badHeader}.${parts[1]}.${parts[2]}` });
    assert.equal(badAlgorithm.status, 401);
  });

  it('checks roles and attendee booking ownership', async () => {
    const attendeeA = await signup('a@example.com', 'password1', 'attendee');
    const attendeeB = await signup('b@example.com', 'password1', 'attendee');
    const organizerA = await provisionOrganizer('owner-a@example.com');
    const organizerB = await provisionOrganizer('owner-b@example.com');

    const deniedCreate = await request('/api/events', {
      method: 'POST',
      token: attendeeA.body.token,
      body: { title: 'Forbidden', city: 'Lagos', startsAt: '2027-02-10T18:00:00Z' },
    });
    assert.equal(deniedCreate.status, 403);

    const event = await request('/api/events', {
      method: 'POST',
      token: organizerA.body.token,
      body: { title: 'Owned', city: 'Lagos', venue: 'Studio', startsAt: '2027-02-10T18:00:00Z' },
    });
    assert.equal(event.status, 201);
    const tier = await request(`/api/events/${event.body.id}/tiers`, {
      method: 'POST',
      token: organizerA.body.token,
      body: { name: 'General', priceCents: 100, capacity: 10 },
    });
    await request(`/api/events/${event.body.id}/publish`, { method: 'POST', token: organizerA.body.token });

    const otherOrganizer = await request(`/api/events/${event.body.id}/tiers`, {
      method: 'POST',
      token: organizerB.body.token,
      body: { name: 'Other', priceCents: 100, capacity: 10 },
    });
    assert.equal(otherOrganizer.status, 403);
    const otherPublish = await request(`/api/events/${event.body.id}/publish`, {
      method: 'POST',
      token: organizerB.body.token,
    });
    assert.equal(otherPublish.status, 403);

    const booking = await request('/api/bookings', {
      method: 'POST',
      token: attendeeA.body.token,
      body: { tierId: tier.body.id, quantity: 1 },
    });
    assert.equal(booking.status, 201);
    const otherRead = await request(`/api/bookings/${booking.body.reference}`, { token: attendeeB.body.token });
    assert.equal(otherRead.status, 404);
    assert.equal(otherRead.body.error.code, 'NOT_FOUND');
    const otherCancel = await request(`/api/bookings/${booking.body.reference}/cancel`, {
      method: 'POST',
      token: attendeeB.body.token,
    });
    assert.equal(otherCancel.status, 404);
    assert.equal(otherCancel.body.error.code, 'NOT_FOUND');
    const forbiddenList = await request('/api/bookings', { token: organizerA.body.token });
    assert.equal(forbiddenList.status, 403);
  });
});

describe('Public beta reservation-only mode', () => {
  it('creates unpaid reservations without ticket access and blocks mock payment', async () => {
    const app = createApp({ tokenSecret: 'public-beta-reservation-secret', demoPaymentsEnabled: false });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
    const request = async (path, { method = 'GET', token, body } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: await response.json() };
    };
    try {
      const signup = await request('/api/auth/signup', { method: 'POST', body: { email: 'beta-reservation@example.com', password: 'password1' } });
      const organizer = await app.repository.insertUser({ id: 'beta-organizer', email: 'beta-organizer@example.com', role: 'organizer', passwordHash: await hashPassword('password1'), createdAt: new Date().toISOString() });
      void organizer;
      const organizerLogin = await request('/api/auth/login', { method: 'POST', body: { email: 'beta-organizer@example.com', password: 'password1' } });
      const event = await request('/api/events', { method: 'POST', token: organizerLogin.body.token, body: { title: 'Beta Workshop', city: 'Ikeja', startsAt: '2027-02-10T18:00:00Z' } });
      const tier = await request(`/api/events/${event.body.id}/tiers`, { method: 'POST', token: organizerLogin.body.token, body: { name: 'General', priceCents: 1000, capacity: 2 } });
      await request(`/api/events/${event.body.id}/publish`, { method: 'POST', token: organizerLogin.body.token });
      const booking = await request('/api/bookings', { method: 'POST', token: signup.body.token, body: { tierId: tier.body.id, quantity: 1 } });
      assert.equal(booking.status, 201);
      assert.equal(booking.body.status, 'pending');
      assert.equal(booking.body.paymentStatus, 'unpaid');
      assert.match(booking.body.reference, /^WK-/);
      const detail = await request(`/api/bookings/${booking.body.reference}`, { token: signup.body.token });
      assert.equal(detail.body.ticketCode, undefined);
      const pay = await request(`/api/bookings/${booking.body.reference}/pay`, { method: 'POST', token: signup.body.token, body: { paymentToken: 'tok_success' } });
      assert.equal(pay.status, 409);
      assert.equal(pay.body.error.code, 'INVALID_STATE');
    } finally {
      await new Promise((resolve) => app.server.close(resolve));
      app.repository.close?.();
    }
  });
});
