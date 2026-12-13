import { createHmac, timingSafeEqual } from 'node:crypto';

function encodePayload(payload) {
  const reference = Buffer.from(payload.bookingReference, 'utf8');
  if (reference.length > 200) throw new Error('Booking reference is too long.');
  const issuedAt = payload.iat;
  if (!Number.isInteger(issuedAt) || issuedAt < 0 || issuedAt > 0xffffffff) {
    throw new Error('Issued-at time is outside the supported range.');
  }
  const compact = Buffer.alloc(4 + reference.length);
  compact.writeUInt32BE(issuedAt, 0);
  reference.copy(compact, 4);
  return compact.toString('base64url');
}

function decodePayload(encoded) {
  try {
    const compact = Buffer.from(encoded, 'base64url');
    if (compact.length >= 5) {
      const bookingReference = compact.subarray(4).toString('utf8');
      if (bookingReference.length > 0) {
        return {
          bookingReference,
          iat: compact.readUInt32BE(0),
        };
      }
    }
  } catch {}
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function resolveSecret(secret) {
  if (typeof secret === 'string' && secret.length > 0) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('TICKET_SECRET must be set in production.');
  }
  return 'craftlab-ticket-development-only';
}

function signature(input, secret) {
  return createHmac('sha256', secret).update(input).digest('base64url');
}

export function signTicketToken(bookingReference, options = {}) {
  const reference = typeof bookingReference === 'string'
    ? bookingReference
    : bookingReference?.bookingReference;
  if (typeof reference !== 'string' || reference.length === 0) {
    throw new Error('A booking reference is required.');
  }
  const issuedAt = typeof bookingReference === 'object' && typeof bookingReference.iat === 'number'
    ? bookingReference.iat
    : options.issuedAt instanceof Date
    ? Math.floor(options.issuedAt.getTime() / 1000)
    : typeof options.issuedAt === 'number'
      ? options.issuedAt
      : typeof options.now === 'number'
        ? options.now
        : options.now instanceof Date
          ? Math.floor(options.now.getTime() / 1000)
          : Math.floor(Date.now() / 1000);
  const payload = encodePayload({ bookingReference: reference, iat: issuedAt });
  return `${payload}.${signature(payload, resolveSecret(options.secret))}`;
}

export function verifyTicketToken(token, options = {}) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  let payload;
  try {
    payload = decodePayload(parts[0]);
  } catch {
    return null;
  }
  if (!payload ||
      typeof payload.bookingReference !== 'string' ||
      typeof payload.iat !== 'number') {
    return null;
  }
  let secret;
  try {
    secret = resolveSecret(options.secret);
  } catch {
    return null;
  }
  const expected = Buffer.from(signature(parts[0], secret));
  const supplied = Buffer.from(parts[1]);
  if (supplied.length !== expected.length ||
      !timingSafeEqual(expected, supplied)) {
    return null;
  }
  return payload;
}

export const signTicket = signTicketToken;
export const verifyTicket = verifyTicketToken;
