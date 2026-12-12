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

const DEFAULT_PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));
const MAX_JSON_BYTES = 1_048_576; // 1 MiB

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
});

/**
 * Sends a JSON response with consistent headers.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 */
export function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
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
      },
    });
    return;
  }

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
  const bookingService = createBookingService({
    repository,
    paymentGateway,
    ...(options.now ? { now: options.now } : {}),
  });
  const tokenSecret = options.tokenSecret;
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
    tokenSecret,
    now: guardNow,
  });

  const server = http.createServer(async (req, res) => {
    try {
      const rawUrl = req.url ?? '/';
      const parsedUrl = new URL(rawUrl, 'http://localhost');
      const method = (req.method ?? 'GET').toUpperCase();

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

  return { server, router, repository, eventService, bookingService, paymentGateway };
}
