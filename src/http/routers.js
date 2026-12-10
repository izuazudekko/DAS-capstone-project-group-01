// HTTP routes translate requests into service calls; business rules stay in
// the services. Authentication is enforced with bearer tokens.
import { requireRole } from './guards.js';

function toNumber(value) {
  return value === undefined || value === '' ? undefined : Number(value);
}

function searchCriteria(query) {
  return {
    q: query.q,
    city: query.city,
    from: query.from,
    to: query.to,
    maxPriceCents: toNumber(query.maxPriceCents),
    onlyAvailable: query.onlyAvailable === 'true' || query.onlyAvailable === '1',
  };
}

export function registerApiRoutes(router, {
  eventService,
  bookingService,
  tokenSecret,
  now,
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

  router.get('/api/events/:id', async (request, _response, { params }) => {
    const user = requireRole(request, ['attendee', 'organizer', 'staff'], guardOptions);
    return {
      status: 200,
      body: await eventService.getEvent(user.sub, params.id),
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
    return {
      status: 200,
      body: await bookingService.pay(user.sub, params.reference, await readBody()),
    };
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

  return router;
}
