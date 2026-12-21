import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { loadAuthConfig, loadConfig, loadTicketConfig } from '../src/config.js';
import { createApp, readJsonBody, sendJson } from '../src/http/app.js';

function rawRequest(port, method, reqPath, body = undefined) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method,
        path: reqPath,
        headers:
          body === undefined
            ? {}
            : {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
              },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

describe('Config & HTTP server skeleton', () => {
  let server;
  let port;

  before(async () => {
    const app = createApp();
    app.router.post('/api/test-json', async (req, res) => {
      const payload = await readJsonBody(req);
      sendJson(res, 200, { received: payload });
    });
    app.router.get('/api/test-boom', () => {
      throw new Error('Sensitive database connection string');
    });

    server = app.server;
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('loads default port 3000 and respects PORT env override', () => {
    assert.deepEqual(loadConfig({}), { port: 3000, host: '127.0.0.1' });
    assert.deepEqual(loadConfig({ PORT: '4500', HOST: '0.0.0.0' }), {
      port: 4500,
      host: '0.0.0.0',
    });
    assert.throws(() => loadConfig({ PORT: 'not-a-number' }));
  });

  it('loads auth secrets and validates the documented token lifetime', () => {
    assert.deepEqual(loadAuthConfig({}), {
      tokenSecret: undefined,
      tokenTtlSeconds: 3600,
    });
    assert.deepEqual(loadAuthConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'production-auth-secret-with-32-bytes-minimum',
      TOKEN_TTL_SECONDS: '90',
    }), {
      tokenSecret: 'production-auth-secret-with-32-bytes-minimum',
      tokenTtlSeconds: 90,
    });
    assert.throws(
      () => loadAuthConfig({ NODE_ENV: 'production' }),
      /TOKEN_SECRET must be set/,
    );
    for (const ttl of ['0', '-1', '1.5', 'not-a-number']) {
      assert.throws(() => loadAuthConfig({ TOKEN_TTL_SECONDS: ttl }), /TOKEN_TTL_SECONDS/);
    }
  });

  it('validates production auth and ticket secret strength and separation', () => {
    const valid = {
      NODE_ENV: 'production',
      TOKEN_SECRET: 'auth-secret-that-is-at-least-32-bytes',
      TICKET_SECRET: 'ticket-secret-that-is-at-least-32-bytes',
    };
    assert.equal(loadAuthConfig(valid).tokenSecret, valid.TOKEN_SECRET);
    assert.equal(loadTicketConfig(valid).ticketSecret, valid.TICKET_SECRET);
    for (const bad of [undefined, '', '   ', 'short-secret']) {
      assert.throws(() => loadAuthConfig({ NODE_ENV: 'production', TOKEN_SECRET: bad }));
      assert.throws(() => loadTicketConfig({ NODE_ENV: 'production', TICKET_SECRET: bad }));
    }
    assert.throws(() => loadTicketConfig({ ...valid, TICKET_SECRET: valid.TOKEN_SECRET }), /different/);
    assert.throws(() => loadAuthConfig({ NODE_ENV: 'production', TOKEN_SECRET: '', JWT_SECRET: valid.TOKEN_SECRET }), /non-empty/);
    assert.throws(() => loadTicketConfig({ NODE_ENV: 'production', TICKET_SECRET: '', TICKET_TOKEN_SECRET: valid.TICKET_SECRET }), /non-empty/);
    assert.equal(loadAuthConfig({}).tokenSecret, undefined);
    assert.equal(loadTicketConfig({}).ticketSecret, undefined);
  });

  it('responds 200 {"status":"ok"} on GET /health', async () => {
    const res = await rawRequest(port, 'GET', '/health');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /application\/json/);
    assert.deepEqual(JSON.parse(res.text), { status: 'ok' });
  });

  it('returns consistent JSON 404 for unknown /api paths', async () => {
    const res = await rawRequest(port, 'GET', '/api/does-not-exist');
    assert.equal(res.status, 404);
    const body = JSON.parse(res.text);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.equal(typeof body.error.message, 'string');
  });

  it('returns consistent JSON 400 on malformed JSON', async () => {
    const res = await rawRequest(port, 'POST', '/api/test-json', '{"broken":');
    assert.equal(res.status, 400);
    const body = JSON.parse(res.text);
    assert.equal(body.error.code, 'VALIDATION');
    assert.equal(typeof body.error.message, 'string');
  });

  it('never leaks stack traces or internal details on unexpected errors', async () => {
    const res = await rawRequest(port, 'GET', '/api/test-boom');
    assert.equal(res.status, 500);
    assert.equal(res.text.includes('Sensitive database'), false);
    assert.equal(res.text.includes('at '), false);
    assert.deepEqual(JSON.parse(res.text), {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
      },
    });
  });

  it('serves static files from public/ and blocks path traversal', async () => {
    const home = await rawRequest(port, 'GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.headers['content-type'], /text\/html/);
    assert.match(home.text, /CraftLab/);

    const css = await rawRequest(port, 'GET', '/styles.css');
    assert.equal(css.status, 200);
    assert.match(css.headers['content-type'], /text\/css/);

    for (const badPath of [
      '/../../package.json',
      '/%2e%2e/package.json',
      '/..%2fpackage.json',
    ]) {
      const blocked = await rawRequest(port, 'GET', badPath);
      assert.equal(blocked.status, 403);
      const body = JSON.parse(blocked.text);
      assert.equal(body.error.code, 'FORBIDDEN');
    }
  });
});
