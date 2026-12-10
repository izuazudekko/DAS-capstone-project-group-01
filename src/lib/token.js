import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const DEFAULT_TTL_SECONDS = 60 * 60;

function secretFromEnvironment(secret) {
  if (typeof secret === 'string' && secret.length > 0) return secret;
  const environmentSecret =
    process.env.TOKEN_SECRET ??
    process.env.JWT_SECRET ??
    process.env.SESSION_SECRET;
  if (typeof environmentSecret === 'string' && environmentSecret.length > 0) {
    return environmentSecret;
  }
  return process.env.NODE_ENV === 'test'
    ? 'craftlab-test-secret'
    : 'craftlab-development-only-secret';
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode(value) {
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
}

function signature(input, secret) {
  return createHmac('sha256', secret).update(input).digest('base64url');
}

export function signToken(payload, options = {}) {
  const secret = secretFromEnvironment(options.secret);
  const nowSeconds = options.now instanceof Date
    ? Math.floor(options.now.getTime() / 1000)
    : typeof options.now === 'number'
      ? options.now
      : Math.floor(Date.now() / 1000);
  const ttl = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const fullPayload = {
    ...payload,
    iat: nowSeconds,
    exp: nowSeconds + ttl,
  };
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const body = encode(fullPayload);
  return `${header}.${body}.${signature(`${header}.${body}`, secret)}`;
}

export function verifyToken(token, options = {}) {
  if (typeof token !== 'string') throw unauthenticated();
  const parts = token.split('.');
  if (parts.length !== 3) throw unauthenticated();
  const [headerText, payloadText, suppliedSignature] = parts;
  let header;
  let payload;
  try {
    header = decode(headerText);
    payload = decode(payloadText);
  } catch {
    throw unauthenticated();
  }
  if (!header || header.alg !== 'HS256') throw unauthenticated();
  if (typeof payload.exp !== 'number' || typeof payload.sub !== 'string') {
    throw unauthenticated();
  }

  const secret = secretFromEnvironment(options.secret);
  const expectedSignature = signature(`${headerText}.${payloadText}`, secret);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  if (supplied.length !== expected.length ||
      !timingSafeEqual(expected, supplied)) {
    throw unauthenticated();
  }
  const nowSeconds = options.now instanceof Date
    ? Math.floor(options.now.getTime() / 1000)
    : typeof options.now === 'number'
      ? options.now
      : Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) throw unauthenticated();
  return payload;
}

function unauthenticated() {
  return new DomainError('UNAUTHENTICATED', 'Log in first');
}
