import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterEvents, sortEvents, searchEvents, summarizeEvent } from '../src/domain/eventSearch.js';
import { DomainError } from '../src/domain/errors.js';

const titles = (events) => events.map((e) => e.title);

describe('event search', () => {
  const summaries = [
    { id: 'jazz', title: 'Jazz Night', city: 'Lagos', venue: 'Lagos Hall', startsAt: '2026-12-10T19:00:00Z', status: 'published', tierCount: 1, minPriceCents: 3000, seatsLeft: 50 },
    { id: 'tech', title: 'Tech Summit', city: 'Abuja', venue: 'Abuja Hall', startsAt: '2026-12-05T09:00:00Z', status: 'published', tierCount: 2, minPriceCents: 10000, seatsLeft: 110 },
    { id: 'food', title: 'Food Fair', city: 'Lagos', venue: 'Lagos Hall', startsAt: '2026-12-05T12:00:00Z', status: 'published', tierCount: 1, minPriceCents: 0, seatsLeft: 500 },
    { id: 'sold', title: 'Sold Out Gig', city: 'Ibadan', venue: 'Ibadan Hall', startsAt: '2026-12-20T20:00:00Z', status: 'published', tierCount: 1, minPriceCents: 5000, seatsLeft: 0 },
  ];

  it('summarises tier prices and remaining seats', () => {
    const summary = summarizeEvent(
      { id: 'event-1', title: 'Tech Summit', city: 'Abuja', venue: 'Abuja Hall', startsAt: '2026-12-05T09:00:00Z', status: 'published' },
      [
        { priceCents: 10000, capacity: 100, sold: 0 },
        { priceCents: 25000, capacity: 10, sold: 0 },
      ],
    );
    assert.equal(summary.minPriceCents, 10000);
    assert.equal(summary.seatsLeft, 110);
  });

  describe('filtering', () => {
    it('by city, ignoring case', () => {
      assert.deepEqual(titles(filterEvents(summaries, { city: 'lagos' })).sort(), ['Food Fair', 'Jazz Night']);
    });

    it('filters by region and city together and scopes the price to that location', () => {
      const multiLocation = [{
        id: 'multi', title: 'One Workshop', city: 'Ikeja', venue: 'Lagos Studio',
        startsAt: '2026-12-10T10:00:00Z', minPriceCents: 2000, seatsLeft: 10,
        tiers: [{ name: 'Standard', priceCents: 2000 }],
        locations: [
          { state: 'Lagos State', city: 'Ikeja', tiers: [{ name: 'Standard', priceCents: 2500 }] },
          { state: 'Rivers State', city: 'Port Harcourt', tiers: [{ name: 'Standard', priceCents: 2000 }] },
        ],
      }];
      assert.equal(filterEvents(multiLocation, { state: 'Rivers State', city: 'Port Harcourt', maxPriceCents: 2000 }).length, 1);
      assert.equal(filterEvents(multiLocation, { state: 'Lagos State', city: 'Ikeja', maxPriceCents: 2000 }).length, 0);
      assert.equal(filterEvents(multiLocation, { state: 'Rivers State', city: 'Ikeja' }).length, 0);
    });

    it('by text in the title or venue', () => {
      assert.deepEqual(titles(filterEvents(summaries, { q: 'summit' })), ['Tech Summit']);
      assert.deepEqual(titles(filterEvents(summaries, { q: 'ibadan hall' })), ['Sold Out Gig']);
    });

    it('by maximum price, including free events', () => {
      assert.deepEqual(titles(filterEvents(summaries, { maxPriceCents: 3000 })).sort(), ['Food Fair', 'Jazz Night']);
      assert.deepEqual(titles(filterEvents(summaries, { maxPriceCents: 0 })), ['Food Fair']);
    });

    it('by date range, where a date-only "to" includes the whole day', () => {
      const result = filterEvents(summaries, { from: '2026-12-05', to: '2026-12-05' });
      assert.deepEqual(titles(result).sort(), ['Food Fair', 'Tech Summit']);
    });

    it('can hide sold-out events', () => {
      assert.ok(!titles(filterEvents(summaries, { onlyAvailable: true })).includes('Sold Out Gig'));
    });

    it('rejects nonsense input', () => {
      assert.throws(() => filterEvents(summaries, { from: 'yesterday-ish' }), DomainError);
      assert.throws(() => filterEvents(summaries, { maxPriceCents: -5 }), DomainError);
    });
  });

  describe('sorting', () => {
    it('by date (default), earliest first', () => {
      assert.deepEqual(titles(sortEvents(summaries)), ['Tech Summit', 'Food Fair', 'Jazz Night', 'Sold Out Gig']);
    });

    it('by price, cheapest first', () => {
      assert.deepEqual(titles(sortEvents(summaries, 'price')), ['Food Fair', 'Jazz Night', 'Sold Out Gig', 'Tech Summit']);
    });

    it('by availability, most seats first', () => {
      assert.deepEqual(titles(sortEvents(summaries, 'availability')), [
        'Food Fair',
        'Tech Summit',
        'Jazz Night',
        'Sold Out Gig',
      ]);
    });

    it('does not change the input and rejects unknown sort keys', () => {
      const before = titles(summaries);
      sortEvents(summaries, 'price');
      assert.deepEqual(titles(summaries), before);
      assert.throws(() => sortEvents(summaries, 'constructor'), DomainError);
    });
  });

  it('searchEvents filters then sorts', () => {
    const result = searchEvents(summaries, { city: 'Lagos' }, 'price');
    assert.deepEqual(titles(result), ['Food Fair', 'Jazz Night']);
  });
});
