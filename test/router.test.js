import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError, ERROR_CODES } from '../src/domain/errors.js';
import { createRouter } from '../src/http/router.js';

describe('HTTP router', () => {
  it('matches static paths and extracts :param values', () => {
    const router = createRouter();
    const healthHandler = () => 'health';
    const tierHandler = () => 'tier';

    router.get('/health', healthHandler);
    router.post('/api/workshops/:workshopId/tiers/:tierId', tierHandler);

    const healthMatch = router.match('GET', '/health');
    assert.equal(healthMatch.handler, healthHandler);
    assert.deepEqual(healthMatch.params, {});

    const tierMatch = router.match('post', '/api/workshops/ws-12/tiers/tier%20a');
    assert.equal(tierMatch.handler, tierHandler);
    assert.deepEqual(tierMatch.params, {
      workshopId: 'ws-12',
      tierId: 'tier a',
    });
  });

  it('returns null when method or segment count does not match', () => {
    const router = createRouter();
    router.get('/api/workshops/:id', () => {});

    assert.equal(router.match('POST', '/api/workshops/123'), null);
    assert.equal(router.match('GET', '/api/workshops'), null);
    assert.equal(router.match('GET', '/api/workshops/123/extra'), null);
  });

  it('throws VALIDATION on malformed percent-encoded route params', () => {
    const router = createRouter();
    router.get('/api/workshops/:id', () => {});

    assert.throws(
      () => router.match('GET', '/api/workshops/%E0%A4%A'),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
  });
});
