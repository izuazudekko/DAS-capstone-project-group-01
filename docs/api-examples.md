# CraftLab Build 10 API examples

The live OpenAPI document is served at `/openapi.json`. These examples use the
current routes and field names. Protected routes require an attendee,
organizer, or staff bearer token as stated below. Set the shell variables from
actual responses; the repository does not provide seeded usable passwords.

```sh
BASE=http://127.0.0.1:3000
```

## Signup and login

Public signup creates an attendee only. `name` is optional; the password must
contain at least eight characters.

```sh
curl -i -X POST "$BASE/api/auth/signup" -H 'Content-Type: application/json' \
  -d '{"email":"attendee@example.test","password":"change-this-password","name":"A. Attendee"}'
curl -i -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"email":"attendee@example.test","password":"change-this-password"}'
```

Both responses contain `token` and a public `user` object. Use the returned
token as `ATTENDEE_TOKEN`. Organizer and staff roles are not available through
public signup; those accounts must be provisioned by a trusted operator using
the supported account-administration process. There is no public role-change
route.

```sh
curl -i "$BASE/api/auth/me" -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

## Discover events and locations

```sh
curl -i "$BASE/api/events?city=Lagos&sort=date&onlyAvailable=true&limit=20"
curl -i "$BASE/api/events/cities"
curl -i "$BASE/api/events/$EVENT_ID"
```

Search also accepts `q`, `state` (or `region`), `from`, `to`,
`maxPriceCents`, `sort` (`date`, `price`, or `availability`), `limit`, and
`offset`. Public event details include locations and ticket tiers. Prices are
integer cents (the current UI formats the amount as naira/kobo).

## Create a booking

An attendee can reserve a published tier. When a tier is location-specific,
send its `locationId` as well. The response is a pending booking and its seat
allocation expires 15 minutes after creation.

```sh
curl -i -X POST "$BASE/api/bookings" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"tierId":"TIER_ID","locationId":"LOCATION_ID","quantity":2}'
```

The `locationId` field may be omitted for a tier without a location. Save the
returned booking `reference` as `BOOKING_REFERENCE`.

## Demo payment and retry

Checkout is simulated and disabled unless `DEMO_PAYMENTS_ENABLED=true` is set
in a dedicated demo environment. It never charges a real card or wallet. Use
the existing booking payment endpoint:

```sh
curl -i -X POST "$BASE/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"paymentToken":"tok_declined"}'
```

The declined response leaves the booking pending and retryable while its
original 15-minute payment window remains open. Retry with the same booking
reference and `tok_success`; do not create another booking for a retry.

```sh
curl -i -X POST "$BASE/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"paymentToken":"tok_success"}'
```

Successful demo payment marks the booking paid and returns its ticket details,
including the signed ticket code used by the ticket page and check-in. The
PIN shown by the browser demo is not sent to this API; the supported API tokens
are `tok_success` and `tok_declined`.

## Retrieve tickets and bookings

There is no separate ticket retrieval route. Booking information, including a
paid ticket code, is returned by the attendee-owned booking routes:

```sh
curl -i "$BASE/api/bookings" -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -i "$BASE/api/bookings/$BOOKING_REFERENCE" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

Only the booking owner can retrieve or cancel that booking.

## Assign staff and check in

An organizer can assign a provisioned staff user to an event. The assignment
route accepts the existing staff user ID:

```sh
curl -i -X POST "$BASE/api/events/$EVENT_ID/staff" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"staffUserId":"STAFF_USER_ID"}'
```

An assigned staff member checks in a paid ticket with the ticket code. The
optional `eventId` must match the ticket's event if supplied.

```sh
curl -i -X POST "$BASE/api/checkin" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $STAFF_TOKEN" \
  -d '{"code":"SIGNED_TICKET_CODE","eventId":"EVENT_ID"}'
```

Check-in is event-assignment scoped and a ticket cannot be checked in twice.

## Waitlist lifecycle

Join an unavailable tier (quantity defaults to one if omitted), then list or
cancel the current attendee's entries:

```sh
curl -i -X POST "$BASE/api/ticket-tiers/$TIER_ID/waitlist" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"quantity":2}'
curl -i "$BASE/api/waitlist" -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -i -X POST "$BASE/api/waitlist/$ENTRY_ID/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

When capacity is released, the queue offers the full requested quantity to
the FIFO head. Ordering is `created_at`, then `id`; if the head requests more
seats than available, later smaller requests are not skipped ahead. An offer
reserves those seats for 15 minutes. Accept it with:

```sh
curl -i -X POST "$BASE/api/waitlist/$ENTRY_ID/accept" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

Acceptance returns a **pending booking**, not just a waitlist entry. The
accepted entry stores `booking_reference`; repeating acceptance returns that
same linked booking, including after a lost response. Acceptance starts a
fresh 15-minute payment window. Pay the returned booking reference through
`/api/bookings/{reference}/pay`. Declined payment can be retried until payment
expiry. Offer expiry, offer cancellation, booking expiry, and booking
cancellation release allocated seats exactly once and trigger queue
advancement.

## Cancellation and refunds

An attendee may cancel their own pending or paid booking at:

```sh
curl -i -X POST "$BASE/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

For pending bookings, cancellation releases the held seats. For paid bookings,
the service computes an integer refund against the event start and cancellation
time, sends a positive amount through the existing simulated refund gateway,
and records cancellation/refund state. A zero-refund cancellation skips the
gateway. The policy is:

| Time remaining at cancellation | Refund |
| --- | ---: |
| 7 days or more | 100% |
| 3 days to less than 7 days | 75% |
| 1 day to less than 3 days | 50% |
| Less than 24 hours | 0% |
| At or after event start | 0% |

The API does not expose a separate refund-preview or refund-processing route;
refund processing is part of booking cancellation. Paid booking cancellation
releases inventory and advances the waitlist according to the booking service.

## Expiry

Pending booking payment holds last 15 minutes. Waitlist offers last 15 minutes
for acceptance; acceptance starts a new 15-minute pending-booking payment
period. Expiry is processed at the deadline (the pending payment is still
valid strictly before its expiry). Startup cleanup processes persisted expired
offers and pending bookings before the HTTP server listens, and periodic
cleanup plus queue reconciliation recover interrupted queue advancement.

`GET /openapi.json` is the machine-readable route and schema reference. No
manual expiry endpoint is exposed.
