import { DomainError, ERROR_CODES } from './errors.js';
import { requireWholeKobo } from './inventory.js';
import { mergeSort } from './sorting.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseDateBoundary(value, fieldName, endOfDayIfDateOnly = false) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(ERROR_CODES.VALIDATION, `${fieldName} must be a valid date string.`);
  }

  const trimmed = value.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    const endSuffix = endOfDayIfDateOnly ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const ms = Date.parse(`${trimmed}${endSuffix}`);
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== trimmed) {
      throw new DomainError(ERROR_CODES.VALIDATION, `${fieldName} is not a valid calendar date.`);
    }
    return ms;
  }

  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new DomainError(ERROR_CODES.VALIDATION, `${fieldName} must be a valid ISO date.`);
  }
  return ms;
}

function compareTieBreak(a, b) {
  const titleOrder = a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
  if (titleOrder !== 0) {
    return titleOrder;
  }
  return a.id.localeCompare(b.id);
}

const COMPARATORS = Object.freeze({
  date: (a, b) => {
    const diff = Date.parse(a.startsAt) - Date.parse(b.startsAt);
    return diff !== 0 ? diff : compareTieBreak(a, b);
  },
  price: (a, b) => {
    if (a.minPriceKobo === null && b.minPriceKobo === null) {
      return compareTieBreak(a, b);
    }
    if (a.minPriceKobo === null) {
      return 1;
    }
    if (b.minPriceKobo === null) {
      return -1;
    }
    const diff = a.minPriceKobo - b.minPriceKobo;
    return diff !== 0 ? diff : compareTieBreak(a, b);
  },
  availability: (a, b) => {
    const diff = b.totalSeatsAvailable - a.totalSeatsAvailable;
    return diff !== 0 ? diff : compareTieBreak(a, b);
  },
});

/**
 * Pure filter over workshop summaries. Returns a new array without mutating input.
 *
 * @param {Array<object>} summaries
 * @param {{
 *   q?: string,
 *   city?: string,
 *   from?: string,
 *   to?: string,
 *   maxPriceKobo?: number,
 *   onlyAvailable?: boolean
 * }} [criteria]
 */
export function filterWorkshops(summaries, criteria = {}) {
  if (!Array.isArray(summaries)) {
    throw new DomainError(ERROR_CODES.VALIDATION, 'summaries must be an array.');
  }
  if (criteria === null || typeof criteria !== 'object') {
    throw new DomainError(ERROR_CODES.VALIDATION, 'criteria must be an object.');
  }

  const query =
    criteria.q === undefined ? '' : String(criteria.q).trim().toLowerCase();

  let cityFilter = '';
  if (criteria.city !== undefined) {
    if (typeof criteria.city !== 'string') {
      throw new DomainError(ERROR_CODES.VALIDATION, 'city filter must be a string.');
    }
    cityFilter = criteria.city.trim().toLowerCase();
  }

  const fromMs =
    criteria.from === undefined ? null : parseDateBoundary(criteria.from, 'from', false);
  const toMs =
    criteria.to === undefined ? null : parseDateBoundary(criteria.to, 'to', true);

  const hasMaxPrice =
    criteria.maxPriceKobo !== undefined && criteria.maxPriceKobo !== null;
  const maxPriceKobo = hasMaxPrice
    ? requireWholeKobo(criteria.maxPriceKobo, 'maxPriceKobo')
    : null;

  if (
    criteria.onlyAvailable !== undefined &&
    typeof criteria.onlyAvailable !== 'boolean'
  ) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'onlyAvailable must be a boolean.'
    );
  }
  const onlyAvailable = criteria.onlyAvailable === true;

  return summaries.filter((item) => {
    if (query.length > 0) {
      const searchable = [item.title, item.studio, item.instructorName, item.category]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }

    if (cityFilter.length > 0 && (item.city ?? '').toLowerCase() !== cityFilter) {
      return false;
    }

    const startMs = Date.parse(item.startsAt);
    if (fromMs !== null && startMs < fromMs) {
      return false;
    }
    if (toMs !== null && startMs > toMs) {
      return false;
    }

    if (
      hasMaxPrice &&
      (item.minPriceKobo === null || item.minPriceKobo > maxPriceKobo)
    ) {
      return false;
    }

    if (onlyAvailable && item.totalSeatsAvailable <= 0) {
      return false;
    }

    return true;
  });
}

/**
 * Pure sort over workshop summaries using custom stable mergeSort.
 * Supported sortBy values: 'date', 'price', 'availability'.
 * Always breaks ties by title, then id.
 *
 * @param {Array<object>} summaries
 * @param {'date' | 'price' | 'availability'} [sortBy]
 */
export function sortWorkshops(summaries, sortBy = 'date') {
  if (!Array.isArray(summaries)) {
    throw new DomainError(ERROR_CODES.VALIDATION, 'summaries must be an array.');
  }
  const comparator = COMPARATORS[sortBy];
  if (!comparator) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `Unknown sortBy "${sortBy}". Expected one of: ${Object.keys(COMPARATORS).join(', ')}.`
    );
  }
  return mergeSort(summaries, comparator);
}

/**
 * Pure filter-then-sort pipeline over workshop summaries.
 *
 * @param {Array<object>} summaries
 * @param {Parameters<typeof filterWorkshops>[1]} [criteria]
 * @param {'date' | 'price' | 'availability'} [sortBy]
 */
export function searchWorkshops(summaries, criteria = {}, sortBy = 'date') {
  const filtered = filterWorkshops(summaries, criteria);
  return sortWorkshops(filtered, sortBy);
}
