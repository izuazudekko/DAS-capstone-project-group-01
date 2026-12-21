import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DomainError, ERROR_CODES } from '../domain/errors.js';
import { createBookingService } from '../services/bookingService.js';
import { createEventService } from '../services/eventService.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { createSqliteRepository } from '../repositories/sqlite.js';
import { createRouter } from './router.js';
import { registerApiRoutes } from './routers.js';
import { openApiDocument } from './openapi.js';
import { createAuthService } from '../services/authService.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { createCheckinService } from '../services/checkinService.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { createWaitlistService } from '../services/waitlistService.js';
import { requireUser } from './guards.js';
import { isIP } from 'node:net';

const DEFAULT_PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));
const MAX_JSON_BYTES = 1_048_576; // 1 MiB

function normalizeProxyAddress(address) {
  const value = String(address ?? '').trim().toLowerCase();
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

function trustedProxySet(value) {
  const addresses = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return new Set(addresses.map(normalizeProxyAddress).filter(Boolean));
}

export function clientIpForRequest(request, trustedProxyIps = [], { trustRailwayProxy = false } = {}) {
  const socketIp = normalizeProxyAddress(request.socket?.remoteAddress) || 'unknown';
  if (trustRailwayProxy) {
    const railwayIp = request.headers?.['x-real-ip'];
    if (typeof railwayIp === 'string' && railwayIp.trim() === railwayIp && isIP(railwayIp)) return normalizeProxyAddress(railwayIp);
    return socketIp;
  }
  const trusted = trustedProxySet(trustedProxyIps);
  if (!trusted.has(socketIp) || typeof request.headers?.['x-forwarded-for'] !== 'string') {
    return socketIp;
  }

  const forwarded = request.headers['x-forwarded-for'].split(',').map(normalizeProxyAddress).filter(Boolean);
  let clientIp = socketIp;
  for (let index = forwarded.length - 1; index >= 0 && trusted.has(clientIp); index -= 1) {
    clientIp = forwarded[index];
  }
  return clientIp || socketIp;
}

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
});

const STATUS_BY_ERROR_CODE = Object.freeze({
  [ERROR_CODES.VALIDATION]: 400,
  [ERROR_CODES.NOT_FOUND]: 404,
  [ERROR_CODES.UNAUTHENTICATED]: 401,
  [ERROR_CODES.FORBIDDEN]: 403,
  [ERROR_CODES.PAYMENT_DECLINED]: 402,
  [ERROR_CODES.REFUND_FAILED]: 502,
  [ERROR_CODES.INVALID_STATE]: 409,
  [ERROR_CODES.INVALID_TRANSITION]: 409,
  [ERROR_CODES.SOLD_OUT]: 409,
  [ERROR_CODES.ALREADY_CANCELLED]: 409,
  [ERROR_CODES.CONFLICT]: 409,
  [ERROR_CODES.EMAIL_TAKEN]: 409,
  [ERROR_CODES.INVALID_CREDENTIALS]: 401,
  [ERROR_CODES.INVALID]: 400,
  [ERROR_CODES.DUPLICATE]: 409,
});

/**
 * Sends a JSON response with consistent headers.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 */
export function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  applySecurityHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

/**
 * Reads and parses a JSON request body safely.
 * Throws DomainError(VALIDATION) on malformed JSON or oversized payloads.
 * @param {http.IncomingMessage} req
 * @param {number} [maxBytes]
 */
export async function readJsonBody(req, maxBytes = MAX_JSON_BYTES) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      throw new DomainError(
        ERROR_CODES.VALIDATION,
        'Request body exceeds maximum allowed size.'
      );
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (raw.length === 0) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new DomainError(ERROR_CODES.VALIDATION, 'Malformed JSON request body.');
  }
}

function sendError(res, error) {
  if (error instanceof DomainError) {
    const status = STATUS_BY_ERROR_CODE[error.code] ?? 400;
    sendJson(res, status, {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        ...(error.details?.checkedAt ? { checkedAt: error.details.checkedAt } : {}),
      },
    });
    return;
  }

  console.error('Unhandled HTTP server error:', error);

  // Never expose stack traces or raw internal error messages to clients.
  sendJson(res, 500, {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}

function resolveStaticPath(publicRoot, rawRequestPath) {
  const pathWithoutQuery = String(rawRequestPath ?? '/').split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(pathWithoutQuery);
  } catch {
    return { forbidden: true, filePath: null };
  }

  if (decoded.includes('\0') || decoded.includes('\\')) {
    return { forbidden: true, filePath: null };
  }

  const rawSegments = decoded.split('/');
  if (rawSegments.some((segment) => segment === '..')) {
    return { forbidden: true, filePath: null };
  }

  const relativePath =
    decoded === '/' || decoded === '' ? 'index.html' : decoded.replace(/^\/+/, '');

  const candidate = path.resolve(publicRoot, relativePath);
  const rootPrefix = publicRoot.endsWith(path.sep) ? publicRoot : `${publicRoot}${path.sep}`;
  if (candidate !== publicRoot && !candidate.startsWith(rootPrefix)) {
    return { forbidden: true, filePath: null };
  }

  return { forbidden: false, filePath: candidate };
}

async function tryServeStatic(res, publicRoot, rawUrl) {
  applySecurityHeaders(res);
  const { forbidden, filePath } = resolveStaticPath(publicRoot, rawUrl);
  if (forbidden || !filePath) {
    sendJson(res, 403, {
      error: {
        code: 'FORBIDDEN',
        message: 'Access denied.',
      },
    });
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) {
      sendJson(res, 404, {
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: 'Resource not found.',
        },
      });
      return;
    }

    const content = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      sendJson(res, 404, {
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: 'Resource not found.',
        },
      });
      return;
    }
    throw err;
  }
}

/**
 * Creates the node:http server application and router.
 * @param {{ publicDir?: string, repository?: object, paymentGateway?: object, now?: () => Date }} [options]
 */
export function createApp(options = {}) {
  const publicRoot = path.resolve(options.publicDir ?? DEFAULT_PUBLIC_DIR);
  const router = createRouter();
  const repository =
    options.repository ??
    (options.dbPath === undefined
      ? createSqliteRepository({ dbPath: ':memory:' })
      : createSqliteRepository({ dbPath: options.dbPath }));
  const paymentGateway = options.paymentGateway ?? createMockPaymentGateway();
  const eventService = createEventService({ repository });
  const waitlistService = createWaitlistService({ repository, ...(options.now ? { now: options.now } : {}) });
  const bookingService = createBookingService({
    repository,
    paymentGateway,
    ticketSecret: options.ticketSecret ?? process.env.TICKET_SECRET ?? process.env.TICKET_TOKEN_SECRET,
    ...(options.now ? { now: options.now } : {}),
    onSeatsReleased: (tierId) => waitlistService.offerNext(tierId),
  });
  const tokenSecret = options.tokenSecret;
  const ticketSecret = options.ticketSecret ?? process.env.TICKET_SECRET ?? process.env.TICKET_TOKEN_SECRET;
  const checkinService = createCheckinService({
    repository,
    ticketSecret,
    ...(options.now ? { now: options.now } : {}),
  });
  const loginLimiter = options.loginLimiter ?? createRateLimiter();
  const checkinLimiter = options.checkinLimiter ?? createRateLimiter();
  const rateLimits = options.rateLimits ?? {};
  const signupLimiter = options.signupLimiter ?? createRateLimiter({ windowMs: rateLimits.signupWindowMs ?? 15 * 60_000, max: rateLimits.signupMax ?? 20 });
  const bookingLimiter = options.bookingLimiter ?? createRateLimiter({ windowMs: rateLimits.bookingWindowMs ?? 60_000, max: rateLimits.bookingMax ?? 20 });
  const paymentLimiter = options.paymentLimiter ?? createRateLimiter({ windowMs: rateLimits.paymentWindowMs ?? 60_000, max: rateLimits.paymentMax ?? 10 });
  const waitlistLimiter = options.waitlistLimiter ?? createRateLimiter({ windowMs: rateLimits.waitlistWindowMs ?? 60_000, max: rateLimits.waitlistMax ?? 20 });
  const trustedProxyIps = trustedProxySet(options.trustedProxyIps ?? process.env.TRUSTED_PROXY_IPS);
  const trustRailwayProxy = options.trustRailwayProxy ?? process.env.TRUST_RAILWAY_PROXY === 'true';
  const authService = createAuthService({
    repository,
    tokenSecret,
    ...(options.tokenTtlSeconds === undefined
      ? {}
      : { tokenTtlSeconds: options.tokenTtlSeconds }),
    ...(options.now ? { now: options.now } : {}),
  });
  const guardNow = () => options.now ? options.now() : new Date();

  router.get('/health', (_req, res) => {
    sendJson(res, 200, { status: 'ok' });
  });
  router.get('/openapi.json', () => ({ status: 200, body: openApiDocument }));
  registerAuthRoutes(router, { authService });
  registerApiRoutes(router, {
    eventService,
    bookingService,
    checkinService,
    waitlistService,
    tokenSecret,
    now: guardNow,
    demoPaymentsEnabled: options.demoPaymentsEnabled ?? process.env.DEMO_PAYMENTS_ENABLED === 'true',
  });

  const server = http.createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? '/';
      const parsedUrl = new URL(rawUrl, 'http://localhost');
      const method = (req.method ?? 'GET').toUpperCase();

      const ip = clientIpForRequest(req, [...trustedProxyIps], { trustRailwayProxy });
      const pathname = parsedUrl.pathname;
      let routeLimiter;
      let authenticatedUserId;
      if (method === 'POST' && pathname === '/api/auth/login') routeLimiter = loginLimiter;
      else if (method === 'POST' && pathname === '/api/auth/signup') routeLimiter = signupLimiter;
      else if (method === 'POST' && pathname === '/api/bookings') routeLimiter = bookingLimiter;
      else if (method === 'POST' && /^\/api\/bookings\/[^/]+\/pay$/.test(pathname)) routeLimiter = paymentLimiter;
      else if (method === 'POST' && /^\/api\/ticket-tiers\/[^/]+\/waitlist$/.test(pathname)) routeLimiter = waitlistLimiter;
      if (routeLimiter && routeLimiter !== signupLimiter && routeLimiter !== loginLimiter) {
        try { authenticatedUserId = requireUser(req, { tokenSecret, now: guardNow }).sub; } catch {}
      }
      if (routeLimiter) {
        const keys = authenticatedUserId ? [ip, `user:${authenticatedUserId}`] : [ip];
        let limited = false;
        for (const key of keys) if (!routeLimiter.consume(key).allowed) limited = true;
        if (limited) {
          const message = pathname === '/api/auth/login' ? 'Too many login attempts.'
            : pathname === '/api/auth/signup' ? 'Too many signup attempts.'
              : 'Too many requests. Try again later.';
          sendJson(res, 429, { error: { code: 'TOO_MANY_REQUESTS', message } });
          return;
        }
      }
      if (method === 'POST' && pathname === '/api/checkin') {
        const result = checkinLimiter.consume(ip);
        if (!result.allowed) {
          sendJson(res, 429, {
            error: { code: 'TOO_MANY_REQUESTS', message: 'Too many check-in attempts.' },
          });
          return;
        }
      }

      const matched = router.match(method, parsedUrl.pathname);
      if (matched) {
        const result = await matched.handler(req, res, {
          params: matched.params,
          query: Object.fromEntries(parsedUrl.searchParams),
          readBody: () => readJsonBody(req),
        });
        if (result && !res.headersSent) {
          sendJson(res, result.status ?? 200, result.body);
        }
        return;
      }

      if (parsedUrl.pathname === '/api' || parsedUrl.pathname.startsWith('/api/')) {
        sendJson(res, 404, {
          error: {
            code: ERROR_CODES.NOT_FOUND,
            message: `Route not found: ${method} ${parsedUrl.pathname}`,
          },
        });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 404, {
          error: {
            code: ERROR_CODES.NOT_FOUND,
            message: `Route not found: ${method} ${parsedUrl.pathname}`,
          },
        });
        return;
      }

      await tryServeStatic(res, publicRoot, rawUrl);
    } catch (error) {
      if (!res.headersSent) {
        sendError(res, error);
      } else {
        res.end();
      }
    }
  });

  return {
    server,
    router,
    repository,
    eventService,
    bookingService,
    checkinService,
    waitlistService,
    paymentGateway,
  };
}
