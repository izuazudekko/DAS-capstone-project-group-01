import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError, ERROR_CODES } from '../src/domain/errors.js';
import {
  addTier,
  bookSeats,
  createStore,
  createWorkshop,
  listWorkshopSummaries,
  publishWorkshop,
} from '../src/domain/inventory.js';
import {
  filterWorkshops,
  searchWorkshops,
  sortWorkshops,
} from '../src/domain/workshopSearch.js';

function seedPublishedCatalog() {
  const store = createStore();

  const robotics = createWorkshop(store, {
    title: 'Ikeja Robotics Lab',
    instructorName: 'Ibrahim Musa',
    city: 'Lagos',
    studio: 'Ikeja Maker Annex',
    category: 'Robotics',
    startsAt: '2026-12-10T17:00:00Z',
  });
  addTier(store, robotics.id, { name: 'Bench', priceKobo: 1_200_000, capacity: 8 });
  publishWorkshop(store, robotics.id);

  const ceramics = createWorkshop(store, {
    title: 'Port Harcourt Ceramics Studio',
    instructorName: 'Amaka Okafor',
    city: 'Port Harcourt',
    studio: 'GRA Clay Loft',
    category: 'Ceramics',
    startsAt: '2026-12-10T10:00:00Z',
  });
  const clayTier = addTier(store, ceramics.id, {
    name: 'Wheel Pass',
    priceKobo: 800_000,
    capacity: 2,
  });
  publishWorkshop(store, ceramics.id);
  bookSeats(store, {
    workshopId: ceramics.id,
    tierId: clayTier.id,
    makerName: 'Chidi Eze',
    quantity: 2,
  });

  const leather = createWorkshop(store, {
    title: 'Kano Leathercraft Studio',
    instructorName: 'Aisha Bello',
    city: 'Abuja',
    studio: 'Wuse Craft Yard',
    category: 'Leatherwork',
    startsAt: '2026-12-15T12:00:00Z',
  });
  addTier(store, leather.id, { name: 'Craft Bench', priceKobo: 2_500_000, capacity: 12 });
  publishWorkshop(store, leather.id);

  const woodcraft = createWorkshop(store, {
    title: 'Abuja Woodcraft Intensive',
    instructorName: 'Seyi Balogun',
    city: 'Abuja',
    studio: 'Garki Timber Hall',
    category: 'Woodworking',
    startsAt: '2026-12-15T12:00:00Z',
  });
  addTier(store, woodcraft.id, { name: 'Timber Bench', priceKobo: 1_200_000, capacity: 5 });
  publishWorkshop(store, woodcraft.id);

  // Also create an unpublished draft workshop with no tiers for S05 price-sort edge case.
  const draftNoTiers = createWorkshop(store, {
    title: 'Zaria Printmaking Draft',
    instructorName: 'Kola Dada',
    city: 'Abuja',
    studio: 'Central Print Room',
    startsAt: '2026-12-09T09:00:00Z',
  });

  return { store, draftNoTiers };
}

describe('S05: filterWorkshops, sortWorkshops, and searchWorkshops', () => {
  it('matches q against title or studio ignoring case', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);

    const byTitle = searchWorkshops(published, { q: 'CERAMICS' });
    assert.deepEqual(
      byTitle.map((w) => w.title),
      ['Port Harcourt Ceramics Studio']
    );

    const byStudio = searchWorkshops(published, { q: 'wuse craft' });
    assert.deepEqual(
      byStudio.map((w) => w.title),
      ['Kano Leathercraft Studio']
    );
  });

  it('filters by exact city ignoring case', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);

    const abuja = filterWorkshops(published, { city: 'aBuJa' });
    assert.deepEqual(
      abuja.map((w) => w.title).sort(),
      ['Abuja Woodcraft Intensive', 'Kano Leathercraft Studio']
    );
  });

  it('excludes tier-less workshops from maxPriceKobo and puts them last when sorting by price', () => {
    const { store } = seedPublishedCatalog();
    const all = listWorkshopSummaries(store, { publishedOnly: false });

    const withinBudget = searchWorkshops(all, { maxPriceKobo: 1_200_000 }, 'price');
    assert.deepEqual(
      withinBudget.map((w) => w.title),
      [
        'Port Harcourt Ceramics Studio', // 800_000
        'Abuja Woodcraft Intensive', // 1_200_000 (tie-broken by title)
        'Ikeja Robotics Lab', // 1_200_000
      ]
    );

    const sortedAllByPrice = sortWorkshops(all, 'price');
    assert.equal(
      sortedAllByPrice[sortedAllByPrice.length - 1].title,
      'Zaria Printmaking Draft'
    );
  });

  it('breaks date ties by title then id and handles inclusive date-only to boundaries', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);

    // 2026-12-10 has 10:00 (Port Harcourt) and 17:00 (Ikeja); both are included by to: '2026-12-10'.
    const upToDec10 = searchWorkshops(published, { to: '2026-12-10' }, 'date');
    assert.deepEqual(
      upToDec10.map((w) => w.title),
      ['Port Harcourt Ceramics Studio', 'Ikeja Robotics Lab']
    );

    // 2026-12-15 has two workshops at identical 12:00:00Z timestamp -> broken alphabetically by title.
    const onDec15 = searchWorkshops(
      published,
      { from: '2026-12-15T00:00:00Z', to: '2026-12-15' },
      'date'
    );
    assert.deepEqual(
      onDec15.map((w) => w.title),
      ['Abuja Woodcraft Intensive', 'Kano Leathercraft Studio']
    );
  });

  it('supports onlyAvailable filter and availability sort', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);

    const open = searchWorkshops(published, { onlyAvailable: true }, 'availability');
    assert.deepEqual(
      open.map((w) => w.title),
      [
        'Kano Leathercraft Studio', // 12 seats
        'Ikeja Robotics Lab', // 8 seats
        'Abuja Woodcraft Intensive', // 5 seats
      ]
    );
  });

  it('rejects bad dates, non-whole kobo maxPriceKobo, and unknown sortBy with VALIDATION', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);

    assert.throws(
      () => filterWorkshops(published, { to: '2026-02-30' }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
    assert.throws(
      () => filterWorkshops(published, { from: 'not-a-date' }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
    assert.throws(
      () => filterWorkshops(published, { maxPriceKobo: 500.5 }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
    assert.throws(
      () => sortWorkshops(published, 'random'),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );
  });

  it('never mutates the caller array and handles empty lists', () => {
    const { store } = seedPublishedCatalog();
    const published = listWorkshopSummaries(store);
    const snapshot = published.map((w) => w.id);

    const result = searchWorkshops(published, { onlyAvailable: true }, 'price');
    assert.notEqual(result, published);
    assert.deepEqual(
      published.map((w) => w.id),
      snapshot
    );

    assert.deepEqual(searchWorkshops([], { q: 'anything' }, 'date'), []);
  });
});
