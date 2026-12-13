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
- `npm test`: 84 tests passed, 0 failed.
