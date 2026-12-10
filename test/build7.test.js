import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { signToken, verifyToken } from '../src/lib/token.js';
import { DomainError } from '../src/domain/errors.js';

describe('Build 7 password and token primitives', () => {
  it('stores a salted scrypt hash and verifies only the correct password', async () => {
    const first = await hashPassword('password-one');
    const second = await hashPassword('password-one');
    assert.notEqual(first, second);
    assert.equal(await verifyPassword('password-one', first), true);
    assert.equal(await verifyPassword('wrong-password', first), false);
  });

  it('signs HS256 tokens and rejects expired, edited, and wrong-algorithm tokens', () => {
    const secret = 'test-build7-secret';
    const now = new Date('2027-01-01T00:00:00Z');
    const token = signToken({ sub: 'user-1', role: 'attendee' }, {
      secret,
      now,
      ttlSeconds: 60,
    });
    assert.equal(verifyToken(token, { secret, now: new Date(now.getTime() + 1000) }).sub, 'user-1');

    assert.throws(
      () => verifyToken(token, { secret, now: new Date(now.getTime() + 61000) }),
      (error) => error instanceof DomainError && error.code === 'UNAUTHENTICATED',
    );
    assert.throws(
      () => verifyToken(`${token.slice(0, -1)}x`, { secret, now }),
      (error) => error instanceof DomainError && error.code === 'UNAUTHENTICATED',
    );

    const parts = token.split('.');
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    assert.throws(
      () => verifyToken(`${header}.${parts[1]}.${parts[2]}`, { secret, now }),
      (error) => error instanceof DomainError && error.code === 'UNAUTHENTICATED',
    );
  });
});
