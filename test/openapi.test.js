import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openApiDocument } from '../src/http/openapi.js';
import { createRouter } from '../src/http/router.js';
import { registerApiRoutes } from '../src/http/routers.js';

describe('Build 4 OpenAPI document', () => {
  const router = createRouter();
  router.get('/health', () => {});
  router.get('/openapi.json', () => {});
  registerApiRoutes(router, { eventService: {}, bookingService: {} });

  const operations = Object.entries(openApiDocument.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => ({ method: method.toUpperCase(), path })),
  );

  it('documents only routes that exist', () => {
    for (const { method, path } of operations) {
      const concrete = path.replace(/\{[^}]+\}/g, 'example');
      assert.ok(router.match(method, concrete), `${method} ${path} is documented but has no route`);
    }
  });

  it('documents every Build 4 endpoint without later-build auth routes', () => {
    const expected = [
      'GET /health',
      'GET /openapi.json',
      'POST /api/events',
      'GET /api/events',
      'POST /api/events/{id}/tiers',
      'POST /api/events/{id}/publish',
      'POST /api/bookings',
      'POST /api/bookings/{reference}/pay',
      'POST /api/bookings/{reference}/cancel',
    ];
    assert.deepEqual(operations.map(({ method, path }) => `${method} ${path}`).sort(), expected.sort());
    assert.match(openApiDocument.info.description, /x-user-id/);
    assert.equal(openApiDocument.paths['/api/auth/login'], undefined);
  });

  it('points every $ref at a defined schema', () => {
    const refs = JSON.stringify(openApiDocument).match(/#\/components\/schemas\/\w+/g) ?? [];
    for (const target of refs) {
      const name = target.split('/').at(-1);
      assert.ok(openApiDocument.components.schemas[name], `${target} is not defined`);
    }
  });
});
