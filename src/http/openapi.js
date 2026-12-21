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
const bearerSecurity = [{ bearerAuth: [] }];
const eventId = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };
const bookingReference = {
  name: 'reference',
  in: 'path',
  required: true,
  schema: { type: 'string' },
};
const errors = {
  400: { description: 'Invalid input.', ...json(ref('Error')) },
  401: { description: 'A valid bearer token is missing or expired.', ...json(ref('Error')) },
  404: { description: 'Resource not found.', ...json(ref('Error')) },
  409: { description: 'Invalid state or insufficient capacity.', ...json(ref('Error')) },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'CraftLab Build 10 API',
    version: '10.1.0',
    description:
      'Authenticated event booking API. Send bearer tokens for protected routes. Prices are whole cents.',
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
    '/api/auth/signup': {
      post: {
        summary: 'Create an account',
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['email', 'password'],
            properties: {
              email: { type: 'string', format: 'email' },
              password: { type: 'string', minLength: 8 },
              role: { type: 'string', enum: ['attendee'], default: 'attendee' },
            },
          }),
        },
        responses: { 201: { description: 'Created attendee account and signed token.', ...json(ref('AuthResult')) }, ...errors },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Log in',
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['email', 'password'],
            properties: { email: { type: 'string' }, password: { type: 'string' } },
          }),
        },
        responses: { 200: { description: 'Signed token and public user record.', ...json(ref('AuthResult')) }, ...errors },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Get the current account',
        security: bearerSecurity,
        responses: { 200: { description: 'Current user.', ...json(ref('User')) }, ...errors },
      },
    },
    '/api/events': {
      post: {
        summary: 'Create a draft event',
        security: bearerSecurity,
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['title', 'city', 'startsAt'],
            properties: {
              title: { type: 'string' },
              city: { type: 'string' },
              venue: { type: 'string' },
              description: { type: 'string' },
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
          { name: 'state', in: 'query', schema: { type: 'string' } },
          { name: 'region', in: 'query', schema: { type: 'string', description: 'Alias for state.' } },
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
    '/api/events/cities': {
      get: {
        summary: 'List cities that have published workshops',
        responses: {
          200: {
            description: 'Distinct city names from currently published workshops.',
            ...json({ type: 'array', items: { type: 'string' } }),
          },
        },
      },
    },
    '/api/events/{id}/tiers': {
      post: {
        summary: 'Add a ticket tier',
        parameters: [eventId],
        security: bearerSecurity,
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
    '/api/events/{id}/locations': {
      post: {
        summary: 'Add a location to a workshop',
        parameters: [eventId], security: bearerSecurity,
        requestBody: { required: true, ...json({ type: 'object', required: ['state', 'city'], properties: {
          state: { type: 'string' }, city: { type: 'string' }, venue: { type: 'string' },
        } }) },
        responses: { 201: { description: 'Created location.', ...json(ref('Location')) }, ...errors },
      },
    },
    '/api/events/{id}/staff': {
      get: {
        summary: 'List staff assigned to an event',
        parameters: [eventId],
        security: bearerSecurity,
        responses: { 200: { description: 'Assigned staff accounts.', ...json({ type: 'array', items: { type: 'object' } }) }, ...errors },
      },
      post: {
        summary: 'Assign a staff account to an event',
        parameters: [eventId],
        security: bearerSecurity,
        requestBody: { required: true, ...json({ type: 'object', required: ['staffUserId'], properties: { staffUserId: { type: 'string' } } }) },
        responses: { 201: { description: 'Updated staff assignments.', ...json({ type: 'array', items: { type: 'object' } }) }, ...errors },
      },
    },
    '/api/events/{id}/staff/{staffUserId}': {
      delete: {
        summary: 'Remove a staff assignment from an event',
        parameters: [eventId, { name: 'staffUserId', in: 'path', required: true, schema: { type: 'string' } }],
        security: bearerSecurity,
        responses: { 200: { description: 'Updated staff assignments.', ...json({ type: 'array', items: { type: 'object' } }) }, ...errors },
      },
    },
    '/api/locations/{id}/tiers': {
      post: {
        summary: 'Add a ticket category to a location',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        security: bearerSecurity,
        requestBody: { required: true, ...json({ type: 'object', required: ['name', 'priceCents', 'capacity'], properties: {
          name: { type: 'string' }, priceCents: { type: 'integer', minimum: 0 }, capacity: { type: 'integer', minimum: 1 },
        } }) },
        responses: { 201: { description: 'Created location ticket category.', ...json(ref('Tier')) }, ...errors },
      },
    },
    '/api/locations/{id}': {
      patch: {
        summary: 'Update a workshop location',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        security: bearerSecurity,
        requestBody: { required: true, ...json({ type: 'object', properties: {
          state: { type: 'string' }, city: { type: 'string' }, venue: { type: 'string' },
        } }) },
        responses: { 200: { description: 'Updated location.', ...json(ref('Location')) }, ...errors },
      },
    },
    '/api/ticket-tiers/{id}': {
      patch: {
        summary: 'Update a location ticket category and capacity',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        security: bearerSecurity,
        requestBody: { required: true, ...json({ type: 'object', properties: {
          name: { type: 'string' }, priceCents: { type: 'integer', minimum: 0 }, capacity: { type: 'integer', minimum: 1 },
        } }) },
        responses: { 200: { description: 'Updated ticket category.', ...json(ref('Tier')) }, ...errors },
      },
    },
    '/api/events/mine': {
      get: {
        summary: 'List the current organizer events',
        security: bearerSecurity,
        responses: { 200: { description: 'Organizer events.', ...json({ type: 'array', items: ref('Event') }) }, ...errors },
      },
    },
    '/api/events/{id}': {
      get: {
        summary: 'Get an event',
        parameters: [eventId],
        responses: { 200: { description: 'Public workshop details.', ...json(ref('Event')) }, ...errors },
      },
    },
    '/api/events/{id}/publish': {
      post: {
        summary: 'Publish an event',
        parameters: [eventId],
        security: bearerSecurity,
        responses: { 200: { description: 'Published event.', ...json(ref('Event')) }, ...errors },
      },
    },
    '/api/events/{id}/unpublish': {
      post: {
        summary: 'Unpublish an event',
        parameters: [eventId],
        security: bearerSecurity,
        responses: { 200: { description: 'Draft event.', ...json(ref('Event')) }, ...errors },
      },
    },
    '/api/bookings': {
      post: {
        summary: 'Book tickets',
        description: 'Creates a pending booking. Its payment window is 15 minutes from creation; expiry releases its seats exactly once.',
        security: bearerSecurity,
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['tierId', 'quantity'],
            properties: {
              locationId: { type: 'string' },
              tierId: { type: 'string' },
              quantity: { type: 'integer', minimum: 1, maximum: 10 },
            },
          }),
        },
        responses: { 201: { description: 'Pending booking.', ...json(ref('Booking')) }, ...errors },
      },
      get: {
        summary: 'List the current attendee bookings',
        security: bearerSecurity,
        responses: {
          200: { description: 'The attendee bookings.', ...json({ type: 'array', items: ref('Booking') }) },
          ...errors,
        },
      },
    },
    '/api/bookings/{reference}': {
      get: {
        summary: 'Get one own booking',
        parameters: [bookingReference],
        security: bearerSecurity,
        responses: { 200: { description: 'Own booking.', ...json(ref('Booking')) }, ...errors },
      },
    },
    '/api/bookings/{reference}/pay': {
      post: {
        summary: 'Pay for a booking',
        description: 'Uses the demo payment flow when DEMO_PAYMENTS_ENABLED is true. A declined attempt leaves the booking pending and retryable until its 15-minute payment expiry. A successful payment returns the paid booking and signed ticket code.',
        parameters: [bookingReference],
        security: bearerSecurity,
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
          409: { description: 'Demo payment is disabled or booking is no longer payable.', ...json(ref('Error')) },
        },
      },
    },
    '/api/bookings/{reference}/cancel': {
      post: {
        summary: 'Cancel an owned pending or paid booking',
        description: 'Cancelling a pending booking releases its seats. Cancelling a paid booking applies the time-based refund policy (100% at least 7 days before event start; 75% from 3 to under 7 days; 50% from 1 to under 3 days; 0% under 24 hours or at/after start). Zero-refund cancellation skips the gateway. Inventory is released once and waitlist advancement is attempted.',
        parameters: [bookingReference],
        security: bearerSecurity,
        responses: { 200: { description: 'Cancelled booking.', ...json(ref('Booking')) }, ...errors },
      },
    },
    '/api/ticket-tiers/{id}/waitlist': {
      post: {
        summary: 'Join a sold-out tier waitlist',
        description: 'Adds the attendee to the tier queue. Offers are made FIFO by created_at then id, reserve the full requested quantity for 15 minutes, and do not skip a queue head whose full quantity does not fit.',
        parameters: [ { name: 'id', in: 'path', required: true, schema: { type: 'string' } } ],
        security: bearerSecurity,
        requestBody: { ...json({
          type: 'object',
          properties: { quantity: { type: 'integer', minimum: 1 } },
        }) },
        responses: { 201: { description: 'Waitlist entry created.', ...json({ type: 'object' }) }, ...errors },
      },
    },
    '/api/waitlist': {
      get: {
        summary: 'List current attendee waitlist entries',
        security: bearerSecurity,
        responses: { 200: { description: 'Waitlist entries.', ...json({ type: 'array', items: { type: 'object' } }) }, ...errors },
      },
    },
    '/api/waitlist/{id}/cancel': {
      post: {
        summary: 'Cancel a waitlist entry',
        description: 'Cancels the attendee-owned entry. If it has an active offer, its temporary seat reservation is released once and the queue is advanced.',
        parameters: [ { name: 'id', in: 'path', required: true, schema: { type: 'string' } } ],
        security: bearerSecurity,
        responses: { 200: { description: 'Cancelled waitlist entry.', ...json({ type: 'object' }) }, ...errors },
      },
    },
    '/api/waitlist/{id}/accept': {
      post: {
        summary: 'Accept a waitlist seat offer',
        description: 'Atomically converts the offered seat reservation into a pending booking without incrementing inventory again. Acceptance starts a fresh 15-minute payment window. Repeated acceptance returns the same booking linked by booking_reference; an expired offer is rejected and its reservation is released once.',
        parameters: [ { name: 'id', in: 'path', required: true, schema: { type: 'string' } } ],
        security: bearerSecurity,
        responses: { 200: { description: 'The pending booking created from the offer, or the same linked pending booking on repeated acceptance.', ...json(ref('Booking')) }, ...errors },
      },
    },
    '/api/checkin': {
      post: {
        summary: 'Check in a paid booking',
        security: bearerSecurity,
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['code'],
            properties: {
              code: { type: 'string' },
              eventId: { type: 'string' },
            },
          }),
        },
        responses: {
          200: { description: 'Ticket admitted.', ...json({ type: 'object' }) },
          400: errors[400],
          401: errors[401],
          403: { description: 'Only staff may check in tickets.', ...json(ref('Error')) },
          409: { description: 'Ticket was already used.', ...json(ref('Error')) },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: error,
      AuthResult: {
        type: 'object',
        properties: { token: { type: 'string' }, user: ref('User') },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          email: { type: 'string' },
          name: { type: ['string', 'null'] },
          role: { type: 'string', enum: ['attendee', 'organizer', 'staff'] },
        },
      },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          city: { type: 'string' },
          venue: { type: 'string' },
          description: { type: 'string' },
          startsAt: { type: 'string', format: 'date-time' },
          status: { type: 'string' },
          tiers: { type: 'array', items: ref('Tier') },
          locations: { type: 'array', items: ref('Location') },
          organizer: {
            type: 'object',
            properties: { name: { type: 'string' } },
          },
        },
      },
      Tier: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          eventId: { type: 'string' },
          locationId: { type: 'string' },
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
          locationId: { type: 'string' },
          quantity: { type: 'integer' },
          amountCents: { type: 'integer' },
          status: { type: 'string', enum: ['pending', 'paid', 'cancelled', 'refunded', 'checked_in'] },
          paymentStatus: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          paidAt: { type: 'string', format: 'date-time' },
          ticketCode: { type: 'string', description: 'Returned for paid bookings.' },
          location: ref('Location'),
        },
      },
      Location: {
        type: 'object', properties: {
          id: { type: 'string' }, eventId: { type: 'string' }, state: { type: 'string' }, city: { type: 'string' },
          venue: { type: 'string' }, tiers: { type: 'array', items: ref('Tier') },
        },
      },
    },
  },
};
