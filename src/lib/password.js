import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('Password is required.');
  }
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt:${salt.toString('base64url')}:${Buffer.from(derived).toString('base64url')}`;
}

export function hashPasswordSync(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('Password is required.');
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, KEY_LENGTH);
  return `scrypt:${salt.toString('base64url')}:${derived.toString('base64url')}`;
}

export async function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || typeof encoded !== 'string') return false;
  const [scheme, saltText, hashText, ...extra] = encoded.split(':');
  if (scheme !== 'scrypt' || extra.length > 0 || !saltText || !hashText) return false;
  try {
    const salt = Buffer.from(saltText, 'base64url');
    const expected = Buffer.from(hashText, 'base64url');
    if (salt.length === 0 || expected.length !== KEY_LENGTH) return false;
    const actual = await scryptAsync(password, salt, KEY_LENGTH);
    return timingSafeEqual(expected, Buffer.from(actual));
  } catch {
    return false;
  }
}

export function verifyPasswordSync(password, encoded) {
  if (typeof password !== 'string' || typeof encoded !== 'string') return false;
  const [scheme, saltText, hashText, ...extra] = encoded.split(':');
  if (scheme !== 'scrypt' || extra.length > 0 || !saltText || !hashText) return false;
  try {
    const salt = Buffer.from(saltText, 'base64url');
    const expected = Buffer.from(hashText, 'base64url');
    if (salt.length === 0 || expected.length !== KEY_LENGTH) return false;
    const actual = scryptSync(password, salt, KEY_LENGTH);
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
