import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function bearerToken(request) {
  const header = request.headers?.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function requireUser(request, options = {}) {
  const token = bearerToken(request);
  if (!token) throw new DomainError('UNAUTHENTICATED', 'Log in first');
  try {
    const resolvedNow =
      typeof options.now === 'function' ? options.now() : options.now;
    return options.verifyToken
      ? options.verifyToken(token)
      : verifyToken(token, { secret: options.tokenSecret, now: resolvedNow });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError('UNAUTHENTICATED', 'Log in first');
  }
}

export function requireRole(request, roles, options = {}) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  const user = requireUser(request, options);
  if (!allowed.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action');
  }
  return user;
}
