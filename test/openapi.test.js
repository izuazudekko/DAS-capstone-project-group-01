import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openApiDocument } from '../src/http/openapi.js';
import { createRouter } from '../src/http/router.js';
import { registerApiRoutes } from '../src/http/routers.js';
import { registerAuthRoutes } from '../src/routes/auth.js';

describe('Build 7 OpenAPI document', () => {
  const router = createRouter();
  router.get('/health', () => {});
  router.get('/openapi.json', () => {});
  registerApiRoutes(router, { eventService: {}, bookingService: {} });
  registerAuthRoutes(router, { authService: {} });

  const operations = Object.entries(openApiDocument.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => ({ method: method.toUpperCase(), path })),
  );

  it('documents only routes that exist', () => {
    for (const { method, path } of operations) {
      const concrete = path.replace(/\{[^}]+\}/g, 'example');
      assert.ok(router.match(method, concrete), `${method} ${path} is documented but has no route`);
    }
  });

  it('documents every Build 7 auth and application endpoint', () => {
    const expected = [
      'GET /health',
      'GET /openapi.json',
      'POST /api/auth/signup',
      'POST /api/auth/login',
      'GET /api/auth/me',
      'POST /api/events',
      'GET /api/events',
      'GET /api/events/mine',
      'GET /api/events/{id}',
      'POST /api/events/{id}/tiers',
      'POST /api/events/{id}/publish',
      'POST /api/events/{id}/unpublish',
      'POST /api/bookings',
      'GET /api/bookings',
      'GET /api/bookings/{reference}',
      'POST /api/bookings/{reference}/pay',
      'POST /api/bookings/{reference}/cancel',
    ];
    assert.deepEqual(operations.map(({ method, path }) => `${method} ${path}`).sort(), expected.sort());
  });

  it('documents public signup as attendee-only', () => {
    const role = openApiDocument.paths['/api/auth/signup'].post.requestBody.content[
      'application/json'
    ].schema.properties.role;
    assert.deepEqual(role.enum, ['attendee']);
    assert.equal(role.default, 'attendee');
  });

  it('points every $ref at a defined schema', () => {
    const refs = JSON.stringify(openApiDocument).match(/#\/components\/schemas\/\w+/g) ?? [];
    for (const target of refs) {
      const name = target.split('/').at(-1);
      assert.ok(openApiDocument.components.schemas[name], `${target} is not defined`);
    }
  });
});
