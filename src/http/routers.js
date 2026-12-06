// HTTP routes translate requests into service calls; business rules stay in
// the services. Build 4 identifies callers with the x-user-id header.

function actorId(request) {
  return request.headers['x-user-id'];
}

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

export function registerApiRoutes(router, { eventService, bookingService }) {
  router.post('/api/events', async (request, _response, { readBody }) => ({
    status: 201,
    body: await eventService.createEvent(actorId(request), await readBody()),
  }));

  router.post('/api/events/:id/tiers', async (request, _response, { params, readBody }) => ({
    status: 201,
    body: await eventService.addTier(actorId(request), params.id, await readBody()),
  }));

  router.post('/api/events/:id/publish', async (request, _response, { params }) => ({
    status: 200,
    body: await eventService.publishEvent(actorId(request), params.id),
  }));

  router.get('/api/events', async (_request, _response, { query }) => ({
    status: 200,
    body: await eventService.searchPublishedEventsPage(
      searchCriteria(query),
      query.sort || 'date',
      { limit: toNumber(query.limit), offset: toNumber(query.offset) },
    ),
  }));

  router.post('/api/bookings', async (request, _response, { readBody }) => ({
    status: 201,
    body: await bookingService.book(actorId(request), await readBody()),
  }));

  router.post('/api/bookings/:reference/pay', async (request, _response, { params, readBody }) => ({
    status: 200,
    body: await bookingService.pay(actorId(request), params.reference, await readBody()),
  }));

  router.post('/api/bookings/:reference/cancel', async (request, _response, { params }) => ({
    status: 200,
    body: await bookingService.cancel(actorId(request), params.reference),
  }));

  return router;
}
