import test from 'node:test';
import assert from 'node:assert/strict';
import { craftLabBackTarget } from '../public/js/backNavigation.js';

test('back navigation uses browser history for a previous CraftLab page', () => {
  assert.equal(craftLabBackTarget({
    currentUrl: 'https://craftlab.example/workshop.html?id=w1',
    referrer: 'https://craftlab.example/?state=Lagos%20State',
    historyLength: 3,
  }), null);
});

test('direct visits and external referrers fall back to discovery', () => {
  assert.equal(craftLabBackTarget({ currentUrl: 'https://craftlab.example/tickets.html', referrer: '', historyLength: 1 }), '/');
  assert.equal(craftLabBackTarget({ currentUrl: 'https://craftlab.example/tickets.html', referrer: 'https://outside.example/', historyLength: 5 }), '/');
});
