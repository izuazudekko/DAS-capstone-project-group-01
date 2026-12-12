
import { DomainError, ERROR_CODES } from './errors.js';
import { newId, newReference } from './ids.js';
import { WaitlistQueue } from './waitlistQueue.js';

const MIN_SEATS_PER_BOOKING = 1;
const MAX_SEATS_PER_BOOKING = 10;
const WAITLIST_OFFER_DURATION_MS = 15 * 60 * 1000;

function requireStore(store) {
  if (
    !store ||
    !(store.workshops instanceof Map) ||
    !(store.reservationsById instanceof Map) ||
    !(store.reservationsByReference instanceof Map) ||
    !(store.waitlists instanceof Map) ||
    !(store.waitlistOffers instanceof Map)
  ) {
    throw new DomainError(ERROR_CODES.VALIDATION, 'Invalid booking store instance.');
  }
}

function requireNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `${fieldName} must be a non-empty string.`
    );
  }
  return value.trim();
}

export function requireWholeKobo(value, fieldName) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `${fieldName} must be a non-negative integer in whole kobo (never decimals).`
    );
  }
  return value;
}

function requireIntegerInRange(value, fieldName, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `${fieldName} must be an integer between ${min} and ${max}.`
    );
  }
  return value;
}

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function requireValidDateString(value, fieldName) {
  const trimmed = requireNonEmptyString(value, fieldName);
  const ms = Date.parse(trimmed);

  if (!Number.isFinite(ms)) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `${fieldName} must be a valid date string.`
    );
  }

  if (
    DATE_ONLY_PATTERN.test(trimmed) &&
    new Date(ms).toISOString().slice(0, 10) !== trimmed
  ) {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      `${fieldName} is not a valid calendar date.`
    );
  }

  return trimmed;
}

// Gets a workshop or throws NOT_FOUND.
function getWorkshopOrThrow(store, workshopId) {
  const id = requireNonEmptyString(workshopId, 'workshopId');
  const workshop = store.workshops.get(id);

  if (!workshop) {
    throw new DomainError(
      ERROR_CODES.NOT_FOUND,
      `Workshop not found: ${id}`
    );
  }

  return workshop;
}

// Gets a workshop and one of its tiers or throws NOT_FOUND.
function getWorkshopAndTierOrThrow(store, workshopId, tierId) {
  const workshop = getWorkshopOrThrow(store, workshopId);
  const id = requireNonEmptyString(tierId, 'tierId');
  const tier = workshop.tiers.get(id);

  if (!tier) {
    throw new DomainError(
      ERROR_CODES.NOT_FOUND,
      `Tier not found: ${id}`
    );
  }

  return { workshop, tier };
}

function getWaitlistOrThrow(store, tierId) {
  const tid = requireNonEmptyString(tierId, 'tierId');
  const queue = store.waitlists.get(tid);

  if (!queue) {
    throw new DomainError(
      ERROR_CODES.NOT_FOUND,
      `Waitlist not found for tier: ${tid}`
    );
  }

  return queue;
}

function createWaitlistOffer(store, tier, now = new Date()) {
  const existingOffer = store.waitlistOffers.get(tier.id);

  if (existingOffer) {
    return existingOffer;
  }

  const waitlist = getWaitlistOrThrow(store, tier.id);
  const entry = waitlist.peek();

  if (!entry || tier.seatsAvailable < entry.seatsRequested) {
    return null;
  }

  const offer = {
    id: newId(),
    workshopId: entry.workshopId,
    tierId: entry.tierId,
    waitlistEntryId: entry.id,
    makerName: entry.makerName,
    seatsRequested: entry.seatsRequested,
    createdAt: now.toISOString(),
    expiresAt: new Date(
      now.getTime() + WAITLIST_OFFER_DURATION_MS
    ).toISOString(),
    status: 'active',
  };

  tier.seatsAvailable -= entry.seatsRequested;
  store.waitlistOffers.set(tier.id, offer);

  return offer;
}

function generateUniqueReference(reservationsByReference) {
  let reference = newReference();

  while (reservationsByReference.has(reference)) {
    reference = newReference();
  }

  return reference;
}

/**
 * Creates an isolated in-memory workshop booking store.
 * @returns {{
 *   workshops: Map<string, object>,
 *   reservationsById: Map<string, object>,
 *   reservationsByReference: Map<string, object>,
 *   waitlists: Map<string, WaitlistQueue>,
 *   waitlistOffers: Map<string, object>
 * }}
 */
export function createStore() {
  return {
    workshops: new Map(),
    reservationsById: new Map(),
    reservationsByReference: new Map(),
    waitlists: new Map(),
    waitlistOffers: new Map(),
  };
}

/**
 * Registers a new studio workshop session in draft status (hidden from public listing).
 * @param {ReturnType<typeof createStore>} store
 * @param {{ title: string, instructorName: string, city: string, studio?: string, location?: string, startsAt: string, category?: string }} input
 */
export function createWorkshop(store, input) {
  requireStore(store);

  if (!input || typeof input !== 'object') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'Workshop details are required.'
    );
  }

  const title = requireNonEmptyString(input.title, 'title');
  const instructorName = requireNonEmptyString(
    input.instructorName,
    'instructorName'
  );
  const city = requireNonEmptyString(input.city, 'city');
  const studio = requireNonEmptyString(
    input.studio ?? input.location,
    'studio'
  );
  const startsAt = requireValidDateString(input.startsAt, 'startsAt');
  const category =
    input.category === undefined
      ? 'General'
      : requireNonEmptyString(input.category, 'category');

  const workshop = {
    id: newId(),
    title,
    instructorName,
    city,
    studio,
    category,
    startsAt,
    status: 'draft',
    tiers: new Map(),
    createdAt: new Date().toISOString(),
  };

  store.workshops.set(workshop.id, workshop);
  return workshop;
}

/**
 * Adds a seat/pass tier with whole-kobo pricing and capacity to a workshop.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} workshopId
 * @param {{ name: string, priceKobo: number, capacity: number }} input
 */
export function addTier(store, workshopId, input) {
  requireStore(store);

  const workshop = getWorkshopOrThrow(store, workshopId);

  if (!input || typeof input !== 'object') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'Tier details are required.'
    );
  }

  const name = requireNonEmptyString(input.name, 'name');
  const priceKobo = requireWholeKobo(input.priceKobo, 'priceKobo');
  const capacity = requireIntegerInRange(
    input.capacity,
    'capacity',
    1,
    Number.MAX_SAFE_INTEGER
  );

  const tier = {
    id: newId(),
    workshopId: workshop.id,
    name,
    priceKobo,
    capacity,
    sold: 0,
    seatsAvailable: capacity,
  };

  workshop.tiers.set(tier.id, tier);
  store.waitlists.set(tier.id, new WaitlistQueue());

  return tier;
}

/**
 * Publishes a workshop so it appears in public listings.
 * Throws INVALID_STATE if the workshop has no pass tiers configured.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} workshopId
 */
export function publishWorkshop(store, workshopId) {
  requireStore(store);

  const workshop = getWorkshopOrThrow(store, workshopId);

  if (workshop.tiers.size === 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_STATE,
      `Workshop "${workshop.title}" cannot be published without at least one pass tier.`
    );
  }

  workshop.status = 'published';
  return workshop;
}

/**
 * Unpublishes a workshop back to draft status, hiding it from public listings.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} workshopId
 */
export function unpublishWorkshop(store, workshopId) {
  requireStore(store);

  const workshop = getWorkshopOrThrow(store, workshopId);
  workshop.status = 'draft';

  return workshop;
}

/**
 * Projects a stored workshop into an immutable summary snapshot.
 * @param {object} workshop
 */
export function toWorkshopSummary(workshop) {
  const tiers = Array.from(workshop.tiers.values()).map((tier) => ({
    ...tier,
  }));

  let minPriceKobo = null;
  let maxPriceKobo = null;
  let totalSeatsAvailable = 0;

  for (const tier of tiers) {
    totalSeatsAvailable += tier.seatsAvailable;

    if (minPriceKobo === null || tier.priceKobo < minPriceKobo) {
      minPriceKobo = tier.priceKobo;
    }

    if (maxPriceKobo === null || tier.priceKobo > maxPriceKobo) {
      maxPriceKobo = tier.priceKobo;
    }
  }

  return {
    id: workshop.id,
    title: workshop.title,
    instructorName: workshop.instructorName,
    city: workshop.city,
    studio: workshop.studio,
    category: workshop.category,
    startsAt: workshop.startsAt,
    status: workshop.status,
    minPriceKobo,
    maxPriceKobo,
    totalSeatsAvailable,
    tiers,
  };
}

/**
 * Lists workshop summaries. Drafts are hidden by default (`publishedOnly = true`).
 * @param {ReturnType<typeof createStore>} store
 * @param {{ publishedOnly?: boolean }} [options]
 */
export function listWorkshopSummaries(store, options = {}) {
  requireStore(store);

  if (options === null || typeof options !== 'object') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'Listing options must be an object.'
    );
  }

  const publishedOnly = options.publishedOnly ?? true;

  if (typeof publishedOnly !== 'boolean') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'publishedOnly must be a boolean.'
    );
  }

  const summaries = [];

  for (const workshop of store.workshops.values()) {
    if (publishedOnly && workshop.status !== 'published') {
      continue;
    }

    summaries.push(toWorkshopSummary(workshop));
  }

  return summaries;
}

/**
 * Books 1 to 10 seats in a single tier. Throws SOLD_OUT without mutating state
 * if fewer than `quantity` seats remain.
 * @param {ReturnType<typeof createStore>} store
 * @param {{ workshopId: string, tierId: string, makerName: string, quantity: number }} input
 */
export function bookSeats(store, input) {
  requireStore(store);

  if (!input || typeof input !== 'object') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'Booking details are required.'
    );
  }

  const makerName = requireNonEmptyString(input.makerName, 'makerName');
  const quantity = requireIntegerInRange(
    input.quantity,
    'quantity',
    MIN_SEATS_PER_BOOKING,
    MAX_SEATS_PER_BOOKING
  );

  const { workshop, tier } = getWorkshopAndTierOrThrow(
    store,
    input.workshopId,
    input.tierId
  );

  if (tier.seatsAvailable < quantity) {
    throw new DomainError(
      ERROR_CODES.SOLD_OUT,
      `Not enough seats in "${tier.name}" for ${workshop.title} (requested ${quantity}, available ${tier.seatsAvailable}).`,
      {
        workshopId: workshop.id,
        tierId: tier.id,
        requested: quantity,
        available: tier.seatsAvailable,
      }
    );
  }

  const id = newId();
  const reference = generateUniqueReference(
    store.reservationsByReference
  );

  const reservation = {
    id,
    reference,
    workshopId: workshop.id,
    tierId: tier.id,
    makerName,
    quantity,
    unitPriceKobo: tier.priceKobo,
    totalKobo: tier.priceKobo * quantity,
    status: 'confirmed',
    createdAt: new Date().toISOString(),
    cancelledAt: null,
  };

  tier.sold += quantity;
  tier.seatsAvailable -= quantity;

  store.reservationsById.set(reservation.id, reservation);
  store.reservationsByReference.set(reservation.reference, reservation);

  return reservation;
}

/**
 * Cancels a confirmed reservation by ID or reference code and releases its seats.
 * Cancelling an already-cancelled reservation throws ALREADY_CANCELLED.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} idOrReference
 */
export function cancelReservation(store, idOrReference) {
  requireStore(store);

  const key = requireNonEmptyString(idOrReference, 'idOrReference');

  const reservation =
    store.reservationsById.get(key) ??
    store.reservationsByReference.get(key.toUpperCase());

  if (!reservation) {
    throw new DomainError(
      ERROR_CODES.NOT_FOUND,
      `Reservation not found: ${key}`
    );
  }

  if (reservation.status === 'cancelled') {
    throw new DomainError(
      ERROR_CODES.ALREADY_CANCELLED,
      `Reservation ${reservation.reference} has already been cancelled.`
    );
  }

  const { tier } = getWorkshopAndTierOrThrow(
    store,
    reservation.workshopId,
    reservation.tierId
  );

  reservation.status = 'cancelled';
  reservation.cancelledAt = new Date().toISOString();

    tier.sold -= reservation.quantity;
  tier.seatsAvailable += reservation.quantity;

  const waitlist = getWaitlistOrThrow(store, tier.id);
  const offer = createWaitlistOffer(store, tier);

  return {
    reservation,
    seatsAvailable: tier.seatsAvailable,
    nextInWaitlist: waitlist.peek() ?? null,
    offer,
  };
}

/**
 * Looks up a reservation by its reference code in O(1) time via Map.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} reference
 */
export function findReservationByReference(store, reference) {
  requireStore(store);

  const normalized = requireNonEmptyString(
    reference,
    'reference'
  ).toUpperCase();

  return store.reservationsByReference.get(normalized) ?? null;
}

/**
 * Adds a maker to a sold-out (or insufficient-capacity) tier's FIFO waitlist.
 * @param {ReturnType<typeof createStore>} store
 * @param {{ workshopId: string, tierId: string, makerName: string, seatsRequested?: number }} input
 */
export function joinWaitlist(store, input) {
  requireStore(store);

  if (!input || typeof input !== 'object') {
    throw new DomainError(
      ERROR_CODES.VALIDATION,
      'Waitlist details are required.'
    );
  }

  const makerName = requireNonEmptyString(input.makerName, 'makerName');

  const seatsRequested =
    input.seatsRequested === undefined
      ? 1
      : requireIntegerInRange(
          input.seatsRequested,
          'seatsRequested',
          MIN_SEATS_PER_BOOKING,
          MAX_SEATS_PER_BOOKING
        );

  const { workshop, tier } = getWorkshopAndTierOrThrow(
    store,
    input.workshopId,
    input.tierId
  );

  if (tier.seatsAvailable >= seatsRequested) {
    throw new DomainError(
      ERROR_CODES.CONFLICT,
      `Tier "${tier.name}" has ${tier.seatsAvailable} seats available; book directly instead of joining the waitlist.`
    );
  }

  const queue = getWaitlistOrThrow(store, tier.id);

  const entry = {
    id: newId(),
    workshopId: workshop.id,
    tierId: tier.id,
    makerName,
    seatsRequested,
    joinedAt: new Date().toISOString(),
  };

  const position = queue.enqueue(entry);

  return { entry, position };
}

/**
 * Peeks at the next person in line for a tier without removing them.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} tierId
 */
export function peekWaitlist(store, tierId) {
  requireStore(store);

  const queue = getWaitlistOrThrow(store, tierId);
  return queue.peek() ?? null;
}

/**
 * Pops the next person from a tier's FIFO waitlist in O(1) time.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} tierId
 */
export function dequeueWaitlist(store, tierId) {
  requireStore(store);

  const queue = getWaitlistOrThrow(store, tierId);
  return queue.dequeue() ?? null;
}

/**
 * Expires waitlist offers and gives available seats to the next maker.
 */
export function expireWaitlistOffers(store, now = new Date()) {
  requireStore(store);

  const expiredOffers = [];

  for (const [tierId, offer] of store.waitlistOffers) {
    if (new Date(offer.expiresAt) > now) continue;

    const { tier } = getWorkshopAndTierOrThrow(
      store,
      offer.workshopId,
      tierId
    );

    tier.seatsAvailable += offer.seatsRequested;
    offer.status = 'expired';
    store.waitlistOffers.delete(tierId);

    const waitlist = getWaitlistOrThrow(store, tierId);
    const firstEntry = waitlist.peek();

    if (firstEntry?.id === offer.waitlistEntryId) {
      waitlist.dequeue();
    }

    const nextOffer = createWaitlistOffer(store, tier, now);

    expiredOffers.push({ offer, nextOffer });
  }

  return expiredOffers;
}