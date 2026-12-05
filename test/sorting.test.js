import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError, ERROR_CODES } from '../src/domain/errors.js';
import { mergeSort } from '../src/domain/sorting.js';

describe('mergeSort (custom stable O(n log n) sort)', () => {
  it('handles empty and single-item lists without mutating inputs', () => {
    const empty = [];
    const sortedEmpty = mergeSort(empty, (a, b) => a - b);
    assert.deepEqual(sortedEmpty, []);
    assert.notEqual(sortedEmpty, empty);

    const single = [{ id: 'only' }];
    const sortedSingle = mergeSort(single, (a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(sortedSingle, [{ id: 'only' }]);
    assert.notEqual(sortedSingle, single);
  });

  it('returns a new sorted array and leaves the input array unchanged', () => {
    const original = [42, 7, 19, 1, 99, 7, 15];
    const snapshot = [...original];

    const asc = mergeSort(original, (a, b) => a - b);
    assert.deepEqual(asc, [1, 7, 7, 15, 19, 42, 99]);
    assert.deepEqual(original, snapshot);
    assert.notEqual(asc, original);
  });

  it('is stable: items with equal keys keep their original relative order', () => {
    const items = [
      { id: 'a1', priceKobo: 1_500_000 },
      { id: 'b1', priceKobo: 800_000 },
      { id: 'a2', priceKobo: 1_500_000 },
      { id: 'b2', priceKobo: 800_000 },
      { id: 'a3', priceKobo: 1_500_000 },
    ];

    const sorted = mergeSort(items, (a, b) => a.priceKobo - b.priceKobo);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ['b1', 'b2', 'a1', 'a2', 'a3']
    );
  });

  it('throws VALIDATION on non-array input or non-function comparator', () => {
    assert.throws(
      () => mergeSort('not-array', (a, b) => a - b),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
    assert.throws(
      () => mergeSort([1, 2], null),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
  });
});
