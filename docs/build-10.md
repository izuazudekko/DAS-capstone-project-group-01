# Build 10: Workshop discovery and browsing

> **Build 10 milestone and amendment history.** The sections below preserve
> the changes and verification statements recorded for that milestone. Later
> Stage 1–3 corrections remain within Build 10; this document is not a
> complete current operations guide. See the root README, API examples,
> architecture and security checklist for current behavior and deployment
> status. Historical test counts below are not claims about the current tree.

## Build 10 amendment: multi-location workshops

### Demonstration workshop data and additive seed behavior

The idempotent `npm run seed:production` command inserts the three published
Build 10 workshops when their stable IDs are absent. It does not correct or
overwrite existing workshops, locations, ticket categories, inventory, bookings,
tickets, or users. A stable ID with conflicting data causes an error. Lagos
Makers Night uses Lagos State, Ikeja, and CraftLab Studio in its original sample
definition; the command does not alter a pre-existing Lagos record.

| Workshop | Region | City | Venue | Date and local time | Standard | VIP |
| --- | --- | --- | --- | --- | --- | --- |
| Abuja Tech & Innovation Night | Federal Capital Territory (FCT) | Abuja Municipal Area Council (AMAC) | Abuja Innovation Hub | 20 February 2027, 5:00 PM | ₦30.00 / 40 | ₦50.00 / 15 |
| Port Harcourt Business Networking Night | Rivers State | Port Harcourt | Port Harcourt Conference Centre | 27 February 2027, 5:00 PM | ₦20.00 / 35 | ₦35.00 / 15 |

Each sample has its own event ID and location. Abuja and Port Harcourt have the
descriptions and independently bookable Standard and VIP categories defined
above in the seed source. Search supports each workshop's name,
region, and city, and the cities are included in the public city filter. Prices
are stored in the existing whole-kobo `priceCents` field: ₦30.00 is `3000`,
₦50.00 is `5000`, ₦20.00 is `2000`, and ₦35.00 is `3500`. The seed checks
stable IDs before inserting, so repeated runs do not duplicate workshops or
categories and do not reset inventory or bookings. Seeding requires an existing
organizer account with the organizer role and a correctly formed scrypt password
hash. The seed never creates placeholder accounts.

Lagos Makers Night is listed separately at Lagos State, Ikeja, CraftLab Studio.
The seed leaves any pre-existing event and related ticket data in place.

For the guarded production command and its required `/data/craftlab.sqlite`
target, see the root README's “Seed the Railway production database” section.
Tests use isolated temporary SQLite databases and never open the Railway path.

- A single workshop can now have multiple locations, each with a region, city,
  venue, ticket categories, prices, and independent capacity.
- Regions and dependent city choices are Lagos State, Federal Capital Territory
  (FCT), and Rivers State. The public listing and organizer forms use the same
  region/city catalog.

| State/Region | Supported cities |
| --- | --- |
| Lagos State | Ikeja, Lekki, Surulere, Yaba, Lagos Island |
| Federal Capital Territory (FCT) | Abuja Municipal Area Council (AMAC), Gwagwalada, Bwari, Kuje, Kubwa |
| Rivers State | Port Harcourt, Obio-Akpor, Eleme, Oyigbo |
- Discovery combines workshop name, region, city, maximum ticket price,
  availability, and the existing date/price/availability sorting.
- Checkout requires a location before showing its categories. A reservation
  stores the location ID; payment confirmation, attendee ticket details, and
  staff check-in verification show the location.
- Organizers can add locations and location-specific ticket categories. Their
  dashboard shows each location's booked tickets, remaining capacity, and
  booking references/statuses. They can also update a location and edit a
  category's name, cents price, or capacity; capacity cannot drop below seats
  already booked.
- Each category remains an independent atomic inventory unit, so a reservation
  or waitlist offer for one location cannot affect another location.

### Sample prices and storage

The existing API and database store `priceCents` as whole kobo, and the UI
divides by 100 when formatting Nigerian naira. For example, `3000` displays
**₦30.00**. The independent Abuja and Port Harcourt sample prices and capacities
are listed above. No extra currency conversion is applied.

### Database migration and compatibility

- Added `event_locations`, plus nullable `location_id` columns on existing
  ticket tiers and bookings.
- When an older database opens, each existing event receives one legacy
  location using its saved city and venue. Existing tiers and bookings are
  linked to that location. User, event, tier, booking, payment, and waitlist
  records are retained.
- Existing event-level tier creation still targets the event's first location;
  the location-specific organizer API is used for new locations.
- Booking and payment amounts remain in the established cents fields. Signed QR
  codes continue to reference the booking, and check-in resolves the saved
  location from that booking.

### Added API operations

- `POST /api/events/:id/locations` adds a location to an organizer's workshop.
- `POST /api/locations/:id/tiers` adds a category to that location.
- `PATCH /api/locations/:id` edits a location and `PATCH /api/ticket-tiers/:id`
  edits its category settings without reducing capacity below sold seats.
- `POST /api/bookings` accepts `locationId` alongside `tierId` and `quantity`.
- `GET /api/events` accepts `state` as well as the existing `city`, search,
  price, availability, sorting, and paging criteria.

## Features

- The public home page searches published workshops using title, venue, city,
  description and ticket-category names.
- City choices come from published workshop records, so the dropdown does not
  suggest locations with no matching database results.
- Search, city, maximum ticket price, date/price sorting and availability
  filters are applied together by the existing event-search service.
- An explicit empty-results message and filter reset are available.
- Public workshop detail pages show description, location, date/time, ticket
  categories, prices, remaining capacity and organizer display name.
- Listing filters are retained when opening details and returning to results.
- Visitors can browse details without an account. Login is requested only when
  they choose to book, and attendees return to the same details page after login.
- Organizers can provide descriptions when creating workshops.
- Both the listing checkout and workshop details checkout support ticket-tier
  selection, quantity selection, a live total, demo payment method selection,
  and a simulated PIN before calling the existing booking/payment API.
- Successful payment shows the confirmed booking and a link to the attendee's
  tickets and QR code.

## Simulated checkout and payment

- The original Build 6 checkout validated card details and completed a booking
  entirely in browser memory. Build 10 keeps the useful tier/quantity/total
  flow but sends reservations and payments through the authenticated Build 7–9
  APIs so seat limits, payment status, and signed tickets remain authoritative.
- Payment methods are explicitly simulated (demo card or demo mobile wallet).
  Use demo PIN `1234` for approval, `0000` to exercise the mock payment
  gateway's decline response, or another PIN to see client-side invalid-PIN
  feedback.
- The PIN is read only in the browser, cleared before the API call, and never
  sent to the server, stored in the database, or logged. The only payment
  credential sent is the existing `tok_success` or `tok_declined` mock token.
  Never enter a real card PIN or real payment credentials.
- A declined payment leaves its booking pending, as before; the checkout keeps
  that booking reference so a retry does not reserve the tickets again.

## API changes

- `GET /api/events/cities` returns distinct city names for published workshops.
- `GET /api/events/:id` now exposes published workshop details without
  authentication. Draft workshops remain unavailable to the public.
- Event create accepts an optional `description`; old SQLite databases migrate
  the new column when the server opens them.
- Existing search parameters and ticket/booking APIs remain unchanged.

## Design decisions

- Search/filtering remains on the homepage and does not redirect.
- With no region selected, city options are database-derived. Selecting a region
  narrows city choices to that region's supported cities.
- A separate `workshop.html?id=...` page makes details directly linkable and
  preserves listing state in a safe local `returnTo` parameter.
- No dependencies were added.

## Verification

- Run `npm test` for endpoint, discovery and existing Build 1–9 regression tests.
- Run `npm start`, browse workshops while signed out, open a detail page, and
  sign in only when pressing **Book now**.
- `npm test` (Node 22): 108 tests passed, 0 failed.
- Browser-tested both checkout entry points: selected VIP ×2 showed ₦200.00;
  an invalid PIN created no booking; a simulated decline left one pending
  booking; retrying approved it without a second reservation. The paid ticket
  and QR code were available from **My tickets**, and captured API request
  bodies contained no PIN.
- Added multi-location automated coverage for region/city dropdown choices,
  combined state/city discovery, per-location prices and capacities, location
  selection through payment and ticket verification, isolated inventory, and
  concurrent oversell prevention.

## Build 10 amendment: Phase 1 booking and access hardening

This is a Build 10 amendment; it does not introduce a Build 11.

- Payment claims are stored on each booking. Conditional state updates prevent
  simultaneous payment attempts, and cancellation is refused while payment is
  in progress. Pending cancellation and successful refund update booking state
  and release inventory together in a SQLite transaction.
- Staff assignments are workshop-specific. Organizers can list, add, and remove
  staff using `GET`/`POST /api/events/:id/staff` and
  `DELETE /api/events/:id/staff/:staffUserId`. Check-in requires the staff
  member's assignment to the ticket's event. A supplied event ID is optional
  and must match the ticket; staff can omit it because the signed ticket
  identifies the workshop.
- Login and check-in rate limits use the connection address by default. Set
  `TRUSTED_PROXY_IPS` to a comma-separated list of exact proxy IP addresses
  only when those proxies control the forwarded-address chain.
- Login return destinations are parsed against the current site origin;
  external URLs and slash/backslash authority variations are rejected.
- The startup migration is additive and transactional. It adds a defaulted
  payment-state column and creates the assignment table without replacing
  existing booking data. Existing bookings remain in `idle` payment state;
  staff must be explicitly assigned to events.

Regression coverage includes concurrent booking, duplicate cancellation,
payment-versus-cancellation, duplicate payment and refund attempts, workshop
staff scope, trusted proxy address resolution, login throttling, and internal
return destinations. Database migration coverage uses a temporary legacy
database and verifies booking values after both the first and repeated upgrade.
