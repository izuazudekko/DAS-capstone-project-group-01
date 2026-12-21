# Build 7: Login, Roles, and a Connected App

> **Historical milestone record.** This page describes the Build 7 design and
> verification snapshot. Current Build 10 behavior is in the root README and
> current API/architecture docs. In particular, today’s public signup only
> creates attendees; organizer and staff accounts require trusted provisioning.

Build 7 starts from the finished Build 6 frontend and adds real authentication,
role checks, private booking ownership, and API-backed browser pages.

## What the Build Includes

- Signup and login with `scrypt` password hashes and signed HS256 bearer tokens.
- Three roles: `attendee`, `organizer`, and `staff`.
- Protected API routes that read the `Authorization: Bearer <token>` header.
- Attendee-only access to personal bookings.
- Organizer-only event creation and management.
- Browser login, my-tickets, organizer-dashboard, and connected public pages.
- Loading and error states for API calls.

## Authentication

Set `TOKEN_SECRET` in the server environment before production use. The server
also accepts `JWT_SECRET` and `SESSION_SECRET` for compatibility. Tokens expire
after one hour by default and can be overridden with a positive whole-number
`TOKEN_TTL_SECONDS`. Startup fails in production if no signing secret is set.

### Signup

The historical Build 7 signup implementation and discussion below should not
be read as permission to self-select a privileged role. Current public signup
rejects any role other than `attendee`.

`POST /api/auth/signup`

```json
{
  "email": "maker@example.com",
  "password": "password123",
  "role": "attendee"
}
```

The role is optional for signup and defaults to `attendee`. Passwords are never
stored or returned by the application; only a random-salt `scrypt` hash is saved.
Public signup does not create organizer or staff accounts. This build has no
public organizer-creation route; those accounts must be provisioned through a
trusted administrative process before they can log in.

### Login

`POST /api/auth/login`

```json
{
  "email": "maker@example.com",
  "password": "password123"
}
```

Wrong passwords and unknown emails both return `INVALID_CREDENTIALS` with the
same response message.

### Current User

`GET /api/auth/me`

Send `Authorization: Bearer <token>`.

## Authorization Rules

- Attendees may book tickets and read/cancel only their own bookings.
- Reading or cancelling another attendee's booking returns `NOT_FOUND`.
- Organizers may create, tier, publish, unpublish, and list their own events.
- An organizer cannot change another organizer's event: `FORBIDDEN`.
- Attendees cannot create events or add tiers: `FORBIDDEN`.
- Missing, malformed, edited, wrong-algorithm, and expired tokens return
  `UNAUTHENTICATED`.

## Browser Pages

- `/login.html`: signup and login.
- `/tickets.html`: attendee's own bookings.
- `/organizer.html`: organizer event and tier management.
- `/`: public event search and attendee booking flow.

## Verification

Run:

```sh
npm test
npm run seed
npm run oversell
npm start
```

The test suite covers signup, login, bad and expired tokens, wrong algorithms,
wrong roles, private booking reads, and organizer event ownership.
