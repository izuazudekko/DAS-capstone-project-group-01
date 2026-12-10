import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken, verifyToken } from '../lib/token.js';

const ROLES = new Set(['attendee', 'organizer', 'staff']);

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    role: user.role,
  };
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw new DomainError('VALIDATION', 'Email is required');
  }
  const email = value.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new DomainError('VALIDATION', 'A valid email is required');
  }
  return email;
}

export function createAuthService({
  repository,
  tokenSecret,
  tokenTtlSeconds = 60 * 60,
  now = () => new Date(),
} = {}) {
  if (!repository) throw new Error('An authentication repository is required.');

  function makeToken(user) {
    return signToken(
      { sub: user.id, role: user.role, email: user.email },
      { secret: tokenSecret, now: now(), ttlSeconds: tokenTtlSeconds },
    );
  }

  return {
    async signup(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }
      const email = normalizeEmail(input.email);
      if (typeof input.password !== 'string' || input.password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters');
      }
      if (input.role !== undefined && input.role !== 'attendee') {
        throw new DomainError('VALIDATION', 'Public signup is limited to the attendee role');
      }
      const role = 'attendee';
      if (await repository.findUserByEmail(email)) {
        throw new DomainError('EMAIL_TAKEN', 'That email is already registered');
      }
      let user;
      try {
        user = await repository.insertUser({
          id: newId(),
          email,
          name: typeof input.name === 'string' ? input.name.trim() || null : null,
          role,
          passwordHash: await hashPassword(input.password),
          createdAt: now().toISOString(),
        });
      } catch (error) {
        if (String(error?.message ?? '').includes('UNIQUE') ||
            await repository.findUserByEmail(email)) {
          throw new DomainError('EMAIL_TAKEN', 'That email is already registered');
        }
        throw error;
      }
      return { token: makeToken(user), user: publicUser(user) };
    },

    async login(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('INVALID_CREDENTIALS', 'Email or password is incorrect');
      }
      const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      const password = typeof input.password === 'string' ? input.password : '';
      const user = await repository.findUserByEmail(email);
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        throw new DomainError('INVALID_CREDENTIALS', 'Email or password is incorrect');
      }
      return { token: makeToken(user), user: publicUser(user) };
    },

    async me(token) {
      const payload = verifyToken(token, { secret: tokenSecret, now: now() });
      const user = await repository.findUserById(payload.sub);
      if (!user) throw new DomainError('UNAUTHENTICATED', 'Log in first');
      return publicUser(user);
    },
  };
}
