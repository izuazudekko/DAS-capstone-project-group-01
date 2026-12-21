import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRateLimiter } from '../src/lib/rateLimit.js';
import { createApp } from '../src/http/app.js';
import { createRateLimiter as rateLimiter } from '../src/lib/rateLimit.js';
import http from 'node:http';
import { signToken } from '../src/lib/token.js';

test('organizer tier names are added as text, never interpolated into HTML', async () => {
  const source = await readFile(new URL('../public/js/organizer.js', import.meta.url), 'utf8');
  assert.equal(source.includes('editTier.innerHTML'), false);
  assert.match(source, /button\.textContent = buttonText/);
  assert.match(source, /makeTierForm\(`Update \$\{tier\.name\}`/);
});

test('rate limiter enforces limits, expires windows, and bounds tracked keys', () => {
  let now = 1000;
  const limiter = createRateLimiter({ windowMs: 100, max: 2, maxKeys: 2, now: () => now });
  assert.equal(limiter.consume('user-a').allowed, true);
  assert.equal(limiter.consume('user-a').allowed, true);
  assert.equal(limiter.consume('user-a').allowed, false);
  assert.equal(limiter.consume('user-b').allowed, true);
  assert.equal(limiter.trackedKeyCount, 2);
  now = 1100;
  assert.equal(limiter.consume('user-a').allowed, true);
  assert.ok(limiter.trackedKeyCount <= 2);
});

test('authenticated rate-limit keys isolate users while retaining an IP key', () => {
  const limiter = createRateLimiter({ max: 1 });
  assert.equal(limiter.consume('ip:127.0.0.1').allowed, true);
  assert.equal(limiter.consume('user:one').allowed, true);
  assert.equal(limiter.consume('user:one').allowed, false);
  assert.equal(limiter.consume('user:two').allowed, true);
});

test('signup limiter allows a normal request and blocks forwarded-IP spoof retries', async () => {
  const app = createApp({ signupLimiter: rateLimiter({ max: 1, windowMs: 60_000 }) });
  await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const port = app.server.address().port;
    const request = (email, forwarded) => new Promise((resolve, reject) => {
      const body = JSON.stringify({ email, password: 'a-safe-test-password' });
      const req = http.request({ hostname: '127.0.0.1', port, method: 'POST', path: '/api/auth/signup', headers: {
        'content-type': 'application/json', 'content-length': Buffer.byteLength(body),
        ...(forwarded ? { 'x-forwarded-for': forwarded } : {}),
      } }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', reject); req.end(body);
    });
    assert.equal(await request('limited@example.test'), 201);
    assert.equal(await request('different@example.test', '203.0.113.77'), 429);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    app.repository.close();
  }
});

test('booking, payment, and waitlist routes enforce configured limits', async () => {
  const secret = 'stage3-rate-limit-test-secret';
  const app = createApp({ tokenSecret: secret, demoPaymentsEnabled: true, rateLimits: {
    bookingMax: 1, paymentMax: 1, waitlistMax: 1,
  } });
  await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const port = app.server.address().port;
    await app.repository.insertUser({ id: 'limited-user', email: 'limited@example.test', role: 'attendee', passwordHash: 'unused' });
    await app.repository.insertUser({ id: 'limited-org', email: 'org@example.test', role: 'organizer', passwordHash: 'unused' });
    await app.repository.insertEvent({ id: 'limited-event', organizerId: 'limited-org', title: 'Limited', city: 'Lagos', startsAt: '2035-01-01T00:00:00Z', status: 'published' });
    await app.repository.insertTier({ id: 'open-tier', eventId: 'limited-event', name: 'Open', priceCents: 100, capacity: 4, sold: 0 });
    await app.repository.insertTier({ id: 'full-tier', eventId: 'limited-event', name: 'Full', priceCents: 100, capacity: 1, sold: 1 });
    const token = signToken({ sub: 'limited-user', role: 'attendee' }, { secret });
    const request = async (path, body) => {
      const response = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: {
        authorization: `Bearer ${token}`, 'content-type': 'application/json',
      }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    };

    const booking = await request('/api/bookings', { tierId: 'open-tier', quantity: 1 });
    assert.equal(booking.status, 201);
    assert.equal((await request('/api/bookings', { tierId: 'open-tier', quantity: 1 })).status, 429);

    const payment = await request(`/api/bookings/${booking.body.reference}/pay`, { paymentToken: 'tok_success' });
    assert.equal(payment.status, 200);
    assert.equal((await request(`/api/bookings/${booking.body.reference}/pay`, { paymentToken: 'tok_success' })).status, 429);

    assert.equal((await request('/api/ticket-tiers/full-tier/waitlist', { quantity: 1 })).status, 201);
    assert.equal((await request('/api/ticket-tiers/full-tier/waitlist', { quantity: 1 })).status, 429);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    app.repository.close();
  }
});
