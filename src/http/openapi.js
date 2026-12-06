const json = (schema) => ({ content: { 'application/json': { schema } } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const error = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message'],
      properties: { code: { type: 'string' }, message: { type: 'string' } },
    },
  },
};
const userHeader = {
  name: 'x-user-id',
  in: 'header',
  required: true,
  description: 'Build 4 caller identifier.',
  schema: { type: 'string' },
};
const eventId = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };
const bookingReference = {
  name: 'reference',
  in: 'path',
  required: true,
  schema: { type: 'string' },
};
const errors = {
  400: { description: 'Invalid input.', ...json(ref('Error')) },
  401: { description: 'x-user-id is missing or invalid.', ...json(ref('Error')) },
  404: { description: 'Resource not found.', ...json(ref('Error')) },
  409: { description: 'Invalid state or insufficient capacity.', ...json(ref('Error')) },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'CraftLab Build 4 API',
    version: '4.0.0',
    description:
      'In-memory event booking API. Send x-user-id to identify the caller; authentication tokens are not part of Build 4. Prices are whole cents.',
  },
  servers: [{ url: '/' }],
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        responses: {
          200: {
            description: 'The server is running.',
            ...json({ type: 'object', properties: { status: { const: 'ok' } } }),
          },
        },
      },
    },
    '/openapi.json': {
      get: {
        summary: 'OpenAPI document',
        responses: { 200: { description: 'This API document.', ...json({ type: 'object' }) } },
      },
    },
    '/api/events': {
      post: {
        summary: 'Create a draft event',
        parameters: [userHeader],
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['title', 'city', 'startsAt'],
            properties: {
              title: { type: 'string' },
              city: { type: 'string' },
              venue: { type: 'string' },
              startsAt: { type: 'string', format: 'date-time' },
            },
          }),
        },
        responses: { 201: { description: 'Created event.', ...json(ref('Event')) }, ...errors },
      },
      get: {
        summary: 'Search published events',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
          { name: 'from', in: 'query', schema: { type: 'string' } },
          { name: 'to', in: 'query', schema: { type: 'string' } },
          { name: 'maxPriceCents', in: 'query', schema: { type: 'integer', minimum: 0 } },
          { name: 'onlyAvailable', in: 'query', schema: { type: 'boolean' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['date', 'price', 'availability'] } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0 } },
        ],
        responses: {
          200: {
            description: 'Matching events.',
            ...json({
              type: 'object',
              properties: {
                events: { type: 'array', items: ref('Event') },
                total: { type: 'integer' },
                limit: { type: 'integer' },
                offset: { type: 'integer' },
              },
            }),
          },
          400: errors[400],
        },
      },
    },
    '/api/events/{id}/tiers': {
      post: {
        summary: 'Add a ticket tier',
        parameters: [userHeader, eventId],
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['name', 'priceCents', 'capacity'],
            properties: {
              name: { type: 'string' },
              priceCents: { type: 'integer', minimum: 0 },
              capacity: { type: 'integer', minimum: 1 },
            },
          }),
        },
        responses: { 201: { description: 'Created tier.', ...json(ref('Tier')) }, ...errors },
      },
    },
    '/api/events/{id}/publish': {
      post: {
        summary: 'Publish an event',
        parameters: [userHeader, eventId],
        responses: { 200: { description: 'Published event.', ...json(ref('Event')) }, ...errors },
      },
    },
    '/api/bookings': {
      post: {
        summary: 'Book tickets',
        parameters: [userHeader],
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['tierId', 'quantity'],
            properties: {
              tierId: { type: 'string' },
              quantity: { type: 'integer', minimum: 1, maximum: 10 },
            },
          }),
        },
        responses: { 201: { description: 'Pending booking.', ...json(ref('Booking')) }, ...errors },
      },
    },
    '/api/bookings/{reference}/pay': {
      post: {
        summary: 'Pay for a booking',
        parameters: [userHeader, bookingReference],
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['paymentToken'],
            properties: { paymentToken: { type: 'string', enum: ['tok_success', 'tok_declined'] } },
          }),
        },
        responses: {
          200: { description: 'Paid booking.', ...json(ref('Booking')) },
          402: { description: 'Mock payment declined; booking remains pending.', ...json(ref('Error')) },
          ...errors,
        },
      },
    },
    '/api/bookings/{reference}/cancel': {
      post: {
        summary: 'Cancel an unpaid booking',
        parameters: [userHeader, bookingReference],
        responses: { 200: { description: 'Cancelled booking.', ...json(ref('Booking')) }, ...errors },
      },
    },
  },
  components: {
    schemas: {
      Error: error,
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          city: { type: 'string' },
          venue: { type: 'string' },
          startsAt: { type: 'string', format: 'date-time' },
          status: { type: 'string' },
          tiers: { type: 'array', items: ref('Tier') },
        },
      },
      Tier: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          eventId: { type: 'string' },
          name: { type: 'string' },
          priceCents: { type: 'integer' },
          capacity: { type: 'integer' },
          sold: { type: 'integer' },
          seatsLeft: { type: 'integer' },
        },
      },
      Booking: {
        type: 'object',
        properties: {
          reference: { type: 'string' },
          eventId: { type: 'string' },
          tierId: { type: 'string' },
          quantity: { type: 'integer' },
          amountCents: { type: 'integer' },
          status: { type: 'string', enum: ['pending', 'paid', 'cancelled'] },
        },
      },
    },
  },
};
