// Event rules for the API: create, add tiers, publish, unpublish, search.
// The repository is passed in, so tests (and Build 5) can give it a different one.

import { DomainError } from '../domain/errors.js';
import { searchEvents, summarizeEvent } from '../domain/eventSearch.js';
import { newId } from '../domain/ids.js';
import { requireDate, requireText, requireWholeNumber } from '../domain/validation.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export function requireActor(actorId) {
  if (typeof actorId !== 'string' || actorId.trim() === '') {
    throw new DomainError('UNAUTHENTICATED', 'Log in first');
  }
  return actorId.trim();
}

function requireObject(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new DomainError('VALIDATION', 'Request body must be a JSON object');
  }
  return input;
}

export function createEventService({ repository }) {
  async function getEvent(eventId) {
    const event = await repository.findEvent(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    return event;
  }

  async function getOwnEvent(actorId, eventId) {
    const event = await getEvent(eventId);
    if (event.organizerId !== actorId) {
      throw new DomainError('FORBIDDEN', 'Only the organizer of this event can change it');
    }
    return event;
  }

  async function withTiers(event, { includeBookings = false } = {}) {
    const tiers = await repository.listTiersForEvent(event.id);
    const enrichedLocations = await locationsWithTiers(event.id, includeBookings);
    return {
      ...summarizeEvent(event, tiers),
      organizerId: event.organizerId,
      tiers: tiers.map((tier) => ({ ...tier, seatsLeft: tier.capacity - tier.sold })),
      locations: enrichedLocations,
    };
  }

  async function locationsWithTiers(eventId, includeBookings = false) {
    const locations = await repository.listLocationsForEvent(eventId);
    return Promise.all(locations.map(async (location) => {
      const locationTiers = await repository.listTiersForLocation(location.id);
      return {
        ...location,
        tiers: locationTiers.map((tier) => ({ ...tier, seatsLeft: tier.capacity - tier.sold })),
        ...(includeBookings ? {
          bookings: (await repository.listBookingsForLocation(location.id)).map(({ reference, tierId, quantity, amountCents, status, createdAt }) => ({ reference, tierId, quantity, amountCents, status, createdAt })),
        } : {}),
      };
    }));
  }

  return {
    async createEvent(actorId, input) {
      const organizerId = requireActor(actorId);
      const { title, city, venue, description, startsAt, state, region } = requireObject(input);
      const event = {
        id: newId(),
        organizerId,
        title: requireText(title, 'title'),
        city: requireText(city, 'city'),
        state: String(state ?? region ?? '').trim(),
        venue: venue === undefined ? '' : String(venue).trim(),
        description: description === undefined ? '' : String(description).trim(),
        startsAt: requireDate(startsAt, 'startsAt'),
        status: 'draft',
      };
      return withTiers(await repository.insertEvent(event));
    },

    async addTier(actorId, eventId, input) {
      const organizerId = requireActor(actorId);
      const { name, priceCents, capacity } = requireObject(input);
      await getOwnEvent(organizerId, eventId);
      const locationId = input.locationId ?? (await repository.listLocationsForEvent(eventId))[0]?.id;
      const location = locationId ? await repository.findLocation(locationId) : undefined;
      if (!location || location.eventId !== eventId) throw new DomainError('VALIDATION', 'Choose a location belonging to this workshop');
      const tier = {
        id: newId(),
        eventId,
        locationId,
        name: requireText(name, 'name'),
        // Money is ALWAYS whole cents.
        priceCents: requireWholeNumber(priceCents, 'priceCents', 0),
        capacity: requireWholeNumber(capacity, 'capacity', 1),
        sold: 0,
      };
      const saved = await repository.insertTier(tier);
      return { ...saved, seatsLeft: saved.capacity - saved.sold };
    },

    async addLocation(actorId, eventId, input) {
      const organizerId = requireActor(actorId);
      await getOwnEvent(organizerId, eventId);
      const { state, city, venue = '' } = requireObject(input);
      return repository.insertLocation({ id: newId(), eventId, state: requireText(state, 'state'), city: requireText(city, 'city'), venue: String(venue).trim() });
    },

    async addLocationTier(actorId, locationId, input) {
      const organizerId = requireActor(actorId);
      const location = await repository.findLocation(locationId);
      if (!location) throw new DomainError('NOT_FOUND', 'Workshop location not found');
      await getOwnEvent(organizerId, location.eventId);
      return this.addTier(organizerId, location.eventId, { ...requireObject(input), locationId });
    },

    async updateLocation(actorId, locationId, input) {
      const userId = requireActor(actorId);
      const location = await repository.findLocation(locationId);
      if (!location) throw new DomainError('NOT_FOUND', 'Workshop location not found');
      await getOwnEvent(userId, location.eventId);
      const body = requireObject(input);
      return repository.updateLocation({
        ...location,
        state: body.state === undefined ? location.state : requireText(body.state, 'state'),
        city: body.city === undefined ? location.city : requireText(body.city, 'city'),
        venue: body.venue === undefined ? location.venue : String(body.venue).trim(),
      });
    },

    async listEventStaff(actorId, eventId) {
      await getOwnEvent(requireActor(actorId), eventId);
      return repository.listStaffForEvent(eventId);
    },

    async assignEventStaff(actorId, eventId, staffUserId) {
      const organizerId = requireActor(actorId);
      await getOwnEvent(organizerId, eventId);
      const staff = await repository.findUserById(requireText(staffUserId, 'staffUserId'));
      if (!staff || staff.role !== 'staff') {
        throw new DomainError('VALIDATION', 'Choose an existing staff account.');
      }
      await repository.assignStaffToEvent(eventId, staff.id);
      return repository.listStaffForEvent(eventId);
    },

    async removeEventStaff(actorId, eventId, staffUserId) {
      await getOwnEvent(requireActor(actorId), eventId);
      if (!(await repository.removeStaffFromEvent(eventId, requireText(staffUserId, 'staffUserId')))) {
        throw new DomainError('NOT_FOUND', 'Staff assignment not found.');
      }
      return repository.listStaffForEvent(eventId);
    },

    async updateTier(actorId, tierId, input) {
      const userId = requireActor(actorId);
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      await getOwnEvent(userId, tier.eventId);
      const body = requireObject(input);
      const capacity = body.capacity === undefined ? tier.capacity : requireWholeNumber(body.capacity, 'capacity', 1);
      if (capacity < tier.sold) throw new DomainError('INVALID_STATE', 'Capacity cannot be lower than tickets already booked');
      const saved = await repository.updateTier({
        ...tier,
        name: body.name === undefined ? tier.name : requireText(body.name, 'name'),
        priceCents: body.priceCents === undefined ? tier.priceCents : requireWholeNumber(body.priceCents, 'priceCents', 0),
        capacity,
      });
      return { ...saved, seatsLeft: saved.capacity - saved.sold };
    },

    async publishEvent(actorId, eventId) {
      const event = await getOwnEvent(requireActor(actorId), eventId);
      const tiers = await repository.listTiersForEvent(eventId);
      if (tiers.length === 0) {
        throw new DomainError('INVALID_STATE', 'Add at least one ticket tier before publishing');
      }
      return withTiers(await repository.updateEvent({ ...event, status: 'published' }));
    },

    async unpublishEvent(actorId, eventId) {
      const event = await getOwnEvent(requireActor(actorId), eventId);
      return withTiers(await repository.updateEvent({ ...event, status: 'draft' }));
    },

    // Drafts are only visible to their organizer. To anyone else they do not exist.
    async getEvent(actorId, eventId) {
      const event = await getEvent(eventId);
      if (event.status !== 'published' && event.organizerId !== actorId) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      const details = await withTiers(event);
      const organizer = await repository.findUserById(event.organizerId);
      return {
        ...details,
        organizer: organizer
          ? { name: organizer.name ?? 'CraftLab organizer' }
          : { name: 'CraftLab organizer' },
      };
    },

    async listPublishedCities() {
      const events = (await repository.listEvents()).filter((event) => event.status === 'published');
      const locations = (await Promise.all(events.map((event) => repository.listLocationsForEvent(event.id)))).flat();
      return [...new Set(locations.map((location) => location.city.trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b));
    },

    async listPublishedStates() {
      const events = (await repository.listEvents()).filter((event) => event.status === 'published');
      const locations = (await Promise.all(events.map((event) => repository.listLocationsForEvent(event.id)))).flat();
      return [...new Set(locations.map((location) => location.state.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    },

    // The organizer's own events, drafts included, for their dashboard.
    async listOwnEvents(actorId) {
      const events = await repository.listEventsByOrganizer(requireActor(actorId));
      return Promise.all(events.map((event) => withTiers(event, { includeBookings: true })));
    },

    async searchPublishedEvents(criteria = {}, sortBy = 'date') {
      const published = (await repository.listEvents()).filter((event) => event.status === 'published');
      const summaries = await Promise.all(
        published.map(async (event) => {
          const tiers = await repository.listTiersForEvent(event.id);
          const locations = await locationsWithTiers(event.id);
          return {
            ...summarizeEvent(event, tiers, locations),
            tiers: tiers.map((tier) => ({ ...tier, seatsLeft: tier.capacity - tier.sold })),
          };
        }),
      );
      return searchEvents(summaries, criteria, sortBy);
    },

    // One page of the search. The caller says how many (limit) and where to start
    // (offset). total is the number of matches before paging, so a screen can say
    // "Showing 20 of 1,342" and know when to stop asking for more.
    async searchPublishedEventsPage(criteria = {}, sortBy = 'date', { limit, offset } = {}) {
      const pageSize = limit === undefined ? DEFAULT_PAGE_SIZE : Math.min(requireWholeNumber(limit, 'limit', 1), MAX_PAGE_SIZE);
      const start = offset === undefined ? 0 : requireWholeNumber(offset, 'offset', 0);
      const all = await this.searchPublishedEvents(criteria, sortBy);
      return { events: all.slice(start, start + pageSize), total: all.length, limit: pageSize, offset: start };
    },
  };
}
