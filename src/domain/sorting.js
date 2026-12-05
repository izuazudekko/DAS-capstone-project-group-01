import { DomainError, ERROR_CODES } from './errors.js';

function merge(left, right, compare) {
  const merged = [];
  let leftIndex = 0;
  let rightIndex = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    // <= preserves stability: equal items from the left half stay ahead of the right half.
    if (compare(left[leftIndex], right[rightIndex]) <= 0) {
      merged.push(left[leftIndex]);
      leftIndex += 1;
    } else {
      merged.push(right[rightIndex]);
      rightIndex += 1;
    }
  }

  while (leftIndex < left.length) {
    merged.push(left[leftIndex]);
    leftIndex += 1;
  }

  while (rightIndex < right.length) {
    merged.push(right[rightIndex]);
    rightIndex += 1;
  }

  return merged;
}

/**
 * Pure, stable O(n log n) merge sort implemented without Array.prototype.sort.
 * Returns a new array and never mutates the input array.
 *
 * @template T
 * @param {T[]} items
 * @param {(a: T, b: T) => number} compare
 * @returns {T[]}
 */
export function mergeSort(items, compare) {
  if (!Array.isArray(items)) {
    throw new DomainError(ERROR_CODES.VALIDATION, 'items must be an array.');
  }
  if (typeof compare !== 'function') {
    throw new DomainError(ERROR_CODES.VALIDATION, 'compare must be a function.');
  }

  if (items.length <= 1) {
    return [...items];
  }

  const middle = Math.floor(items.length / 2);
  const left = mergeSort(items.slice(0, middle), compare);
  const right = mergeSort(items.slice(middle), compare);

  return merge(left, right, compare);
}
