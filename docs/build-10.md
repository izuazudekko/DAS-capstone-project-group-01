# Build 10: Workshop discovery and browsing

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
- City options are database-derived instead of a static list.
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
