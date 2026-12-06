import test from 'node:test';
import assert from 'node:assert/strict';
import { Router } from '../src/http/router.js';

test('router matches method and path parameters', () => {
  const handler = () => 'matched';
  const router = new Router().add('GET', '/events/:eventId/tiers/:tierId', handler);

  assert.deepEqual(router.match('GET', '/events/event%201/tiers/tier-2'), {
    handler,
    statusCode: 200,
    params: { eventId: 'event 1', tierId: 'tier-2' }
  });
  assert.equal(router.match('POST', '/events/event%201/tiers/tier-2'), null);
  assert.equal(router.match('GET', '/events/event%201'), null);
});
