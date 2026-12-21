import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp, clientIpForRequest } from '../src/http/app.js';
import { securityHeaders } from '../src/http/securityHeaders.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { provisionAccount } from '../scripts/provision-user.js';
import { createAuthService } from '../src/services/authService.js';

test('Railway client IP is used only when explicitly trusted and ignores spoofed X-Forwarded-For', () => {
  const request = (headers = {}) => ({ socket: { remoteAddress: '10.0.0.8' }, headers });
  assert.equal(clientIpForRequest(request({ 'x-real-ip': '203.0.113.5' })), '10.0.0.8');
  assert.equal(clientIpForRequest(request()), '10.0.0.8');
  assert.equal(clientIpForRequest(request({ 'x-real-ip': 'not-an-ip' }), [], { trustRailwayProxy: true }), '10.0.0.8');
  assert.equal(clientIpForRequest(request({ 'x-real-ip': '203.0.113.5, 198.51.100.4' }), [], { trustRailwayProxy: true }), '10.0.0.8');
  assert.equal(clientIpForRequest(request({ 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '198.51.100.4' }), [], { trustRailwayProxy: true }), '203.0.113.5');
});

test('authenticated rate limits still count verified identity with Railway IP mode', async () => {
  const app = createApp({ tokenSecret: 'stage5-rate-test-secret', trustRailwayProxy: true,
    rateLimits: { bookingMax: 1 } });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  try {
    const user = await app.repository.insertUser({ id: 'stage5-user', email: 'stage5@example.test', role: 'attendee', passwordHash: '' });
    const { signToken } = await import('../src/lib/token.js');
    const token = signToken({ sub: user.id, role: user.role }, { secret: 'stage5-rate-test-secret' });
    const port = app.server.address().port;
    const request = (xff) => fetch(`http://127.0.0.1:${port}/api/bookings`, { method: 'POST', headers: {
      authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-real-ip': '203.0.113.5', 'x-forwarded-for': xff,
    }, body: JSON.stringify({ tierId: 'absent', quantity: 1 }) });
    assert.notEqual((await request('192.0.2.1')).status, 429);
    assert.equal((await request('192.0.2.2')).status, 429);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    app.repository.close();
  }
});

test('security headers include conservative HSTS only in production', () => {
  assert.equal(securityHeaders({ production: false })['Strict-Transport-Security'], undefined);
  assert.equal(securityHeaders({ production: true })['Strict-Transport-Security'], 'max-age=31536000');
});

test('private provisioning hashes credentials, accepts privileged roles, and refuses duplicates and invalid roles', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'craftlab-stage5-'));
  const repository = createSqliteRepository({ dbPath: path.join(directory, 'accounts.sqlite') });
  try {
    for (const role of ['attendee', 'organizer', 'staff']) {
      const result = await provisionAccount({ repository, role, email: `${role}@example.test`, password: 'private-test-password' });
      const stored = await repository.findUserByEmail(result.email);
      assert.equal(stored.role, role);
      assert.notEqual(stored.passwordHash, 'private-test-password');
      assert.match(stored.passwordHash, /^scrypt:/);
      const auth = createAuthService({ repository, tokenSecret: 'stage5-auth-test-secret' });
      const login = await auth.login({ email: result.email, password: 'private-test-password' });
      assert.equal(login.user.role, role);
      if (role === 'attendee') {
        assert.equal((await auth.signup({ email: 'public-attendee@example.test', password: 'private-test-password' })).user.role, 'attendee');
      } else {
        await assert.rejects(auth.signup({ email: `public-${role}@example.test`, password: 'private-test-password', role }), /attendee role/);
      }
    }
    await assert.rejects(provisionAccount({ repository, role: 'organizer', email: 'staff@example.test', password: 'another-password' }), /already exists/);
    await assert.rejects(provisionAccount({ repository, role: 'admin', email: 'admin@example.test', password: 'another-password' }), /Role must/);
    await assert.rejects(provisionAccount({ repository, role: 'staff', email: 'bad', password: 'short' }), /valid email/);
  } finally {
    repository.close();
    await rm(directory, { recursive: true, force: true });
  }
});
