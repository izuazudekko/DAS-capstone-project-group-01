import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refund.js';

const start = Date.parse('2030-01-20T12:00:00.000Z');
const at = (offset) => new Date(start - offset).toISOString();

test('refund tiers use inclusive 7, 3 and 1 day lower boundaries', () => {
  assert.equal(calculateRefund(10001, new Date(start), at(7 * 86400000)), 10001);
  assert.equal(calculateRefund(10001, new Date(start), at(3 * 86400000)), 7500);
  assert.equal(calculateRefund(10001, new Date(start), at(86400000)), 5000);
  assert.equal(calculateRefund(10001, new Date(start), at(7 * 86400000 - 1)), 7500);
  assert.equal(calculateRefund(10001, new Date(start), at(7 * 86400000 + 1)), 10001);
  assert.equal(calculateRefund(10001, new Date(start), at(3 * 86400000 - 1)), 5000);
  assert.equal(calculateRefund(10001, new Date(start), at(3 * 86400000 + 1)), 7500);
  assert.equal(calculateRefund(10001, new Date(start), at(86400000 - 1)), 0);
  assert.equal(calculateRefund(10001, new Date(start), at(86400000 + 1)), 5000);
});

test('refund returns zero for started events, invalid dates, and invalid amounts', () => {
  assert.equal(calculateRefund(100, new Date(start), new Date(start)), 0);
  assert.equal(calculateRefund(100, new Date(start), new Date(start + 1)), 0);
  assert.equal(calculateRefund(100, 'bad', at(7 * 86400000)), 0);
  assert.equal(calculateRefund(100, new Date(start), 'bad'), 0);
  assert.equal(calculateRefund(100, undefined, at(7 * 86400000)), 0);
  assert.equal(calculateRefund(1, new Date(start), at(3 * 86400000)), 0);
  for (const amount of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(calculateRefund(amount, new Date(start), at(7 * 86400000)), 0);
  }
});
