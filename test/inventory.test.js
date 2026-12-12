import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DomainError, ERROR_CODES } from '../src/domain/errors.js';
import { newId, newReference } from '../src/domain/ids.js';
import {
  addTier,
  bookSeats,
  cancelReservation,
  createStore,
  createWorkshop,
  dequeueWaitlist,
  expireWaitlistOffers,
  findReservationByReference,
  joinWaitlist,
  listWorkshopSummaries,
  peekWaitlist,
  publishWorkshop,
  unpublishWorkshop,
} from '../src/domain/inventory.js';

describe('IDs and readable references (Build 1)', () => {
  it('generates UUID v4 identifiers and unambiguous WK-XXXX-XXXX codes', () => {
    const id = newId();
    assert.match(
      id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    for (let i = 0; i < 40; i += 1) {
      const ref = newReference();
      assert.match(
        ref,
        /^WK-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/
      );
      assert.equal(/[01OIL]/.test(ref), false);
    }
  });
});

describe('S02: Create workshop as draft with validation', () => {
  it('saves a valid workshop as a draft with a new id and hides it from public listing', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Ikeja Robotics Lab',
      instructorName: 'Ibrahim Musa',
      city: 'Lagos',
      studio: 'Ikeja Maker Annex',
      startsAt: '2026-12-18T10:00:00Z',
    });

    assert.ok(workshop.id);
    assert.equal(workshop.status, 'draft');
    assert.deepEqual(listWorkshopSummaries(store), []);
    assert.equal(listWorkshopSummaries(store, { publishedOnly: false }).length, 1);
  });

  it('rejects missing title, missing city/studio, or invalid calendar dates with VALIDATION', () => {
    const store = createStore();

    assert.throws(
      () =>
        createWorkshop(store, {
          title: '   ',
          instructorName: 'Amaka',
          city: 'Abuja',
          studio: 'Wuse Lab',
          startsAt: '2026-12-18T10:00:00Z',
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );

    assert.throws(
      () =>
        createWorkshop(store, {
          title: 'Ceramics',
          instructorName: 'Amaka',
          city: '',
          studio: 'Wuse Lab',
          startsAt: '2026-12-18T10:00:00Z',
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );

    assert.throws(
      () =>
        createWorkshop(store, {
          title: 'Ceramics',
          instructorName: 'Amaka',
          city: 'Abuja',
          studio: 'Wuse Lab',
          startsAt: '2026-02-30',
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
    );

    assert.equal(store.workshops.size, 0);
  });
});

describe('S03: Add pass tiers in whole kobo', () => {
  it('saves a tier with 0 sold and capacity seatsAvailable', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Woodcraft Studio',
      instructorName: 'Seyi Balogun',
      city: 'Lagos',
      studio: 'Yaba Hub',
      startsAt: '2026-12-20T10:00:00Z',
    });

    const tier = addTier(store, workshop.id, {
      name: 'Bench Pass',
      priceKobo: 500_000, // ₦5,000.00
      capacity: 25,
    });

    assert.equal(tier.priceKobo, 500_000);
    assert.equal(tier.sold, 0);
    assert.equal(tier.seatsAvailable, 25);
  });

  it('rejects fractional/negative kobo prices or capacity < 1 with VALIDATION', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Woodcraft Studio',
      instructorName: 'Seyi Balogun',
      city: 'Lagos',
      studio: 'Yaba Hub',
      startsAt: '2026-12-20T10:00:00Z',
    });

    for (const badTier of [
      { name: 'Bench', priceKobo: 1500.5, capacity: 5 },
      { name: 'Bench', priceKobo: -500, capacity: 5 },
      { name: 'Bench', priceKobo: 500_000, capacity: 0 },
    ]) {
      assert.throws(
        () => addTier(store, workshop.id, badTier),
        (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
      );
    }
  });

  it('rejects adding a tier to a nonexistent workshop with NOT_FOUND', () => {
    const store = createStore();
    assert.throws(
      () =>
        addTier(store, 'missing-workshop-id', {
          name: 'Bench',
          priceKobo: 500_000,
          capacity: 10,
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.NOT_FOUND
    );
  });
});

describe('S04: Publish and unpublish workshops', () => {
  it('publishes a workshop with tiers and hides drafts on unpublish', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Enugu Leathercraft',
      instructorName: 'Chidi Eze',
      city: 'Enugu',
      studio: 'Independence Loft',
      startsAt: '2026-12-21T11:00:00Z',
    });

    // Cannot publish without at least one pass tier -> INVALID_STATE.
    assert.throws(
      () => publishWorkshop(store, workshop.id),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.INVALID_STATE
    );
    assert.equal(workshop.status, 'draft');

    addTier(store, workshop.id, {
      name: 'Craft Bench',
      priceKobo: 1_000_000,
      capacity: 10,
    });

    publishWorkshop(store, workshop.id);
    assert.equal(workshop.status, 'published');
    assert.equal(listWorkshopSummaries(store).length, 1);

    unpublishWorkshop(store, workshop.id);
    assert.equal(workshop.status, 'draft');
    assert.equal(listWorkshopSummaries(store).length, 0);
  });

  it('throws NOT_FOUND when publishing or unpublishing an unknown workshop', () => {
    const store = createStore();
    assert.throws(
      () => publishWorkshop(store, 'unknown-id'),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.NOT_FOUND
    );
    assert.throws(
      () => unpublishWorkshop(store, 'unknown-id'),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.NOT_FOUND
    );
  });
});

describe('S06, S07 & S08: Bookings, cancellations, and FIFO waitlist (Build 1)', () => {
  it('books seats in whole kobo, enforces 1..10 limit, and keeps SOLD_OUT atomic', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Soldering Lab',
      instructorName: 'Ibrahim Musa',
      city: 'Abuja',
      studio: 'Wuse Lab',
      startsAt: '2026-12-21T10:00:00Z',
    });
    const tier = addTier(store, workshop.id, {
      name: 'Lab Bench',
      priceKobo: 1_200_000, // ₦12,000.00
      capacity: 3,
    });
    publishWorkshop(store, workshop.id);

    for (const badQty of [0, -1, 2.5, 11]) {
      assert.throws(
        () =>
          bookSeats(store, {
            workshopId: workshop.id,
            tierId: tier.id,
            makerName: 'Tolu',
            quantity: badQty,
          }),
        (err) => err instanceof DomainError && err.code === ERROR_CODES.VALIDATION
      );
    }

    const reservation = bookSeats(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Tolu',
      quantity: 2,
    });
    assert.equal(reservation.unitPriceKobo, 1_200_000);
    assert.equal(reservation.totalKobo, 2_400_000);
    assert.equal(tier.sold, 2);
    assert.equal(tier.seatsAvailable, 1);

    assert.throws(
      () =>
        bookSeats(store, {
          workshopId: workshop.id,
          tierId: tier.id,
          makerName: 'Ngozi',
          quantity: 2,
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.SOLD_OUT
    );

    assert.equal(tier.sold, 2);
    assert.equal(tier.seatsAvailable, 1);
    assert.equal(store.reservationsById.size, 1);
    assert.equal(store.reservationsByReference.size, 1);
  });

  it('looks up by reference in O(1), cancels once, blocks double-cancel, and runs FIFO waitlist', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Ceramics Wheel',
      instructorName: 'Amaka Okafor',
      city: 'Lagos',
      studio: 'Lekki Clay Loft',
      startsAt: '2026-12-22T14:00:00Z',
    });
    const tier = addTier(store, workshop.id, {
      name: 'Studio Pass',
      priceKobo: 950_000,
      capacity: 2,
    });
    publishWorkshop(store, workshop.id);

    assert.throws(
      () =>
        joinWaitlist(store, {
          workshopId: workshop.id,
          tierId: tier.id,
          makerName: 'Early Bird',
          seatsRequested: 1,
        }),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.CONFLICT
    );

    const booking = bookSeats(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Kemi Ade',
      quantity: 2,
    });

    assert.equal(
      findReservationByReference(store, booking.reference.toLowerCase()),
      booking
    );
    assert.equal(findReservationByReference(store, 'WK-NONE-0000'), null);

    const w1 = joinWaitlist(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Dapo',
      seatsRequested: 1,
    });
    const w2 = joinWaitlist(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Zainab',
      seatsRequested: 1,
    });
    assert.equal(w1.position, 1);
    assert.equal(w2.position, 2);

    const cancelled = cancelReservation(store, booking.reference);
    assert.equal(cancelled.reservation.status, 'cancelled');
    assert.equal(tier.sold, 0);
    assert.equal(cancelled.seatsAvailable, 1);
    assert.equal(cancelled.nextInWaitlist.makerName, 'Dapo');

    assert.throws(
      () => cancelReservation(store, booking.id),
      (err) => err instanceof DomainError && err.code === ERROR_CODES.ALREADY_CANCELLED
    );
    assert.equal(tier.seatsAvailable, 1);
    assert.equal(peekWaitlist(store, tier.id).makerName, 'Dapo');
    assert.equal(dequeueWaitlist(store, tier.id).makerName, 'Dapo');
    assert.equal(dequeueWaitlist(store, tier.id).makerName, 'Zainab');
       assert.equal(dequeueWaitlist(store, tier.id), null);
  });

  it('expires a waitlist offer after 15 minutes and offers seats to the next maker', () => {
    const store = createStore();
    const workshop = createWorkshop(store, {
      title: 'Pottery Workshop',
      instructorName: 'Amaka',
      city: 'Lagos',
      studio: 'Clay Studio',
      startsAt: '2026-12-22T14:00:00Z',
    });

    const tier = addTier(store, workshop.id, {
      name: 'Studio Pass',
      priceKobo: 950_000,
      capacity: 2,
    });

    publishWorkshop(store, workshop.id);

    const booking = bookSeats(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Kemi',
      quantity: 2,
    });

    joinWaitlist(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Dapo',
      seatsRequested: 1,
    });

    joinWaitlist(store, {
      workshopId: workshop.id,
      tierId: tier.id,
      makerName: 'Zainab',
      seatsRequested: 1,
    });

    const cancelled = cancelReservation(store, booking.reference);
    const firstOffer = cancelled.offer;

    assert.equal(firstOffer.makerName, 'Dapo');
    assert.equal(firstOffer.status, 'active');

    const beforeExpiry = new Date(
      new Date(firstOffer.expiresAt).getTime() - 1
    );

    assert.deepEqual(expireWaitlistOffers(store, beforeExpiry), []);
    assert.equal(firstOffer.status, 'active');

    const expiryTime = new Date(firstOffer.expiresAt);
    const results = expireWaitlistOffers(store, expiryTime);

    assert.equal(results.length, 1);
    assert.equal(firstOffer.status, 'expired');
    assert.equal(results[0].nextOffer.makerName, 'Zainab');
    assert.equal(results[0].nextOffer.status, 'active');
    assert.equal(tier.seatsAvailable, 1);
  });
});