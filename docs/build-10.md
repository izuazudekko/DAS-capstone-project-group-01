# Build 10: Workshop discovery and browsing

## Build 10 amendment: multi-location workshops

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

The existing API and database store `priceCents` as whole cents, and the UI
divides by 100 when formatting Nigerian naira. Sample editor values therefore
use `2500` to display **₦25.00**, `4000` to display **₦40.00**, and so on. The
sample capacities are Lagos Standard 50/VIP 20, FCT Standard 40/VIP 15, and
Rivers Standard 35/VIP 15. No extra currency conversion is applied.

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
- `npm test`: 87 tests passed, 0 failed.
- Browser-tested both checkout entry points: selected VIP ×2 showed ₦200.00;
  an invalid PIN created no booking; a simulated decline left one pending
  booking; retrying approved it without a second reservation. The paid ticket
  and QR code were available from **My tickets**, and captured API request
  bodies contained no PIN.
- Added multi-location automated coverage for region/city dropdown choices,
  combined state/city discovery, per-location prices and capacities, location
  selection through payment and ticket verification, isolated inventory, and
  concurrent oversell prevention.
