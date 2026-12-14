// HTTP routes translate requests into service calls; business rules stay in
// the services. Authentication is enforced with bearer tokens.
import { requireRole } from './guards.js';
import { DomainError, ERROR_CODES } from '../domain/errors.js';

function toNumber(value) {
  return value === undefined || value === '' ? undefined : Number(value);
}

function searchCriteria(query) {
  return {
    q: query.q,
    city: query.city,
    state: query.state ?? query.region,
    from: query.from,
    to: query.to,
    maxPriceCents: toNumber(query.maxPriceCents),
    onlyAvailable: query.onlyAvailable === 'true' || query.onlyAvailable === '1',
  };
}

export function registerApiRoutes(router, {
  eventService,
  bookingService,
  checkinService,
  waitlistService,
  tokenSecret,
  now,
  demoPaymentsEnabled = false,
}) {
  const guardOptions = { tokenSecret, now };

  router.post('/api/events', async (request, _response, { readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return {
      status: 201,
      body: await eventService.createEvent(user.sub, await readBody()),
    };
  });

  router.post('/api/events/:id/tiers', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return {
      status: 201,
      body: await eventService.addTier(user.sub, params.id, await readBody()),
    };
  });

  router.post('/api/events/:id/locations', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 201, body: await eventService.addLocation(user.sub, params.id, await readBody()) };
  });

  router.post('/api/locations/:id/tiers', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 201, body: await eventService.addLocationTier(user.sub, params.id, await readBody()) };
  });

  router.patch('/api/locations/:id', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 200, body: await eventService.updateLocation(user.sub, params.id, await readBody()) };
  });

  router.get('/api/events/:id/staff', async (request, _response, { params }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 200, body: await eventService.listEventStaff(user.sub, params.id) };
  });

  router.post('/api/events/:id/staff', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    const input = await readBody();
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new DomainError(ERROR_CODES.VALIDATION, 'Request body must be a JSON object');
    }
    return { status: 201, body: await eventService.assignEventStaff(user.sub, params.id, input.staffUserId) };
  });

  router.delete('/api/events/:id/staff/:staffUserId', async (request, _response, { params }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 200, body: await eventService.removeEventStaff(user.sub, params.id, params.staffUserId) };
  });

  router.patch('/api/ticket-tiers/:id', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 200, body: await eventService.updateTier(user.sub, params.id, await readBody()) };
  });

  router.post('/api/events/:id/publish', async (request, _response, { params }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return {
      status: 200,
      body: await eventService.publishEvent(user.sub, params.id),
    };
  });

  router.post('/api/events/:id/unpublish', async (request, _response, { params }) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return {
      status: 200,
      body: await eventService.unpublishEvent(user.sub, params.id),
    };
  });

  router.get('/api/events/mine', async (request) => {
    const user = requireRole(request, 'organizer', guardOptions);
    return { status: 200, body: await eventService.listOwnEvents(user.sub) };
  });

  router.get('/api/events/cities', async () => ({
    status: 200,
    body: await eventService.listPublishedCities(),
  }));

  router.get('/api/events/:id', async (request, _response, { params }) => {
    return {
      status: 200,
      body: await eventService.getEvent(null, params.id),
    };
  });

  router.get('/api/events', async (_request, _response, { query }) => ({
    status: 200,
    body: await eventService.searchPublishedEventsPage(
      searchCriteria(query),
      query.sort || 'date',
      { limit: toNumber(query.limit), offset: toNumber(query.offset) },
    ),
  }));

  router.post('/api/bookings', async (request, _response, { readBody }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return {
      status: 201,
      body: await bookingService.book(user.sub, await readBody()),
    };
  });

  router.post('/api/bookings/:reference/pay', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    // Retained for historical Build 1–10 compatibility, but disabled for the
    // reservation-only public beta. No beta customer can convert a hold to paid.
    if (!demoPaymentsEnabled) {
      await readBody();
      throw new DomainError(ERROR_CODES.INVALID_STATE, 'Online payment is not available yet. Reservations remain unpaid.');
    }
    return { status: 200, body: await bookingService.pay(user.sub, params.reference, await readBody()) };
  });

  router.post('/api/bookings/:reference/cancel', async (request, _response, { params }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return {
      status: 200,
      body: await bookingService.cancel(user.sub, params.reference),
    };
  });

  router.get('/api/bookings', async (request) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return { status: 200, body: await bookingService.listMine(user.sub) };
  });

  router.get('/api/bookings/:reference', async (request, _response, { params }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return {
      status: 200,
      body: await bookingService.getBooking(user.sub, params.reference),
    };
  });

  router.post('/api/checkin', async (request, _response, { readBody }) => {
    const staff = requireRole(request, 'staff', guardOptions);
    const input = await readBody();
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new DomainError(ERROR_CODES.VALIDATION, 'Request body must be a JSON object');
    }
    return {
      status: 200,
      body: await checkinService.checkIn(input.eventId, input.code ?? input.token, staff.sub),
    };
  });

  router.post('/api/ticket-tiers/:id/waitlist', async (request, _response, { params, readBody }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    const input = await readBody();
    return {
      status: 201,
      body: await waitlistService.join(user.sub, params.id, input?.quantity),
    };
  });

  router.get('/api/waitlist', async (request) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return { status: 200, body: await waitlistService.listMine(user.sub) };
  });

  router.post('/api/waitlist/:id/cancel', async (request, _response, { params }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return { status: 200, body: await waitlistService.cancel(user.sub, params.id) };
  });

  router.post('/api/waitlist/:id/accept', async (request, _response, { params }) => {
    const user = requireRole(request, 'attendee', guardOptions);
    return { status: 200, body: await waitlistService.accept(user.sub, params.id) };
  });

  return router;
}
