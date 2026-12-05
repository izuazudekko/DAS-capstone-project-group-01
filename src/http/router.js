import { DomainError, ERROR_CODES } from '../domain/errors.js';

function splitSegments(pathname) {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  if (trimmed === '') {
    return [];
  }
  return trimmed.split('/');
}

function compilePattern(pattern) {
  if (typeof pattern !== 'string' || !pattern.startsWith('/')) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `Route pattern must start with "/": ${pattern}`
    );
  }
  return splitSegments(pattern).map((segment) =>
    segment.startsWith(':') && segment.length > 1
      ? { isParam: true, name: segment.slice(1) }
      : { isParam: false, value: segment }
  );
}

/**
 * Creates a lightweight method + path router supporting :param segments.
 */
export function createRouter() {
  const routes = [];

  function register(method, pattern, handler) {
    if (typeof method !== 'string' || method.trim() === '') {
      throw new DomainError(ERROR_CODES.VALIDATION, 'HTTP method is required.');
    }
    if (typeof handler !== 'function') {
      throw new DomainError(ERROR_CODES.VALIDATION, 'Route handler must be a function.');
    }

    routes.push({
      method: method.trim().toUpperCase(),
      pattern,
      segments: compilePattern(pattern),
      handler,
    });
  }

  function match(method, pathname) {
    const normalizedMethod = String(method ?? 'GET').toUpperCase();
    const requestSegments = splitSegments(pathname);

    for (const route of routes) {
      if (route.method !== normalizedMethod) {
        continue;
      }
      if (route.segments.length !== requestSegments.length) {
        continue;
      }

      const params = {};
      let matched = true;

      for (let i = 0; i < route.segments.length; i += 1) {
        const expected = route.segments[i];
        const actual = requestSegments[i];

        if (expected.isParam) {
          try {
            params[expected.name] = decodeURIComponent(actual);
          } catch {
            throw new DomainError(
              ERROR_CODES.VALIDATION,
              'Malformed URL parameter encoding.'
            );
          }
        } else if (expected.value !== actual) {
          matched = false;
          break;
        }
      }

      if (matched) {
        return { handler: route.handler, params };
      }
    }

    return null;
  }

  return {
    register,
    get: (pattern, handler) => register('GET', pattern, handler),
    post: (pattern, handler) => register('POST', pattern, handler),
    put: (pattern, handler) => register('PUT', pattern, handler),
    patch: (pattern, handler) => register('PATCH', pattern, handler),
    delete: (pattern, handler) => register('DELETE', pattern, handler),
    match,
  };
}
