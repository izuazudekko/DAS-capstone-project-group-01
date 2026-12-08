# Build 4 API examples

Start the server with `npm start` in one terminal. The examples below use `curl`
and a second terminal. The API stores data in SQLite at `data/craftlab.sqlite`,
so records survive server restarts. The commands use Bash-style variables; set
`EVENT_ID`, `TIER_ID`, and `BOOKING_REFERENCE` to the values from the preceding
responses, or substitute those values directly into each URL. Build 4 identifies
callers with `x-user-id`; it does not use login or bearer tokens.

## Create an event

```sh
curl -i -X POST http://127.0.0.1:3000/api/events \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: organizer-1' \
  -d '{"title":"Lagos Makers Night","city":"Lagos","venue":"CraftLab Studio","startsAt":"2027-02-10T18:00:00Z"}'
```

Copy the returned `id` into `$EVENT_ID`.

## Add a ticket tier

```sh
curl -i -X POST "http://127.0.0.1:3000/api/events/$EVENT_ID/tiers" \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: organizer-1' \
  -d '{"name":"General","priceCents":2500,"capacity":10}'
```

Copy the returned `id` into `$TIER_ID`.

## Publish the event

```sh
curl -i -X POST "http://127.0.0.1:3000/api/events/$EVENT_ID/publish" \
  -H 'x-user-id: organizer-1'
```

## Search published events

```sh
curl -i "http://127.0.0.1:3000/api/events?city=Lagos&maxPriceCents=3000&sort=date&onlyAvailable=true"
```

## Book tickets

```sh
curl -i -X POST http://127.0.0.1:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: attendee-1' \
  -d "{\"tierId\":\"$TIER_ID\",\"quantity\":2}"
```

Copy the returned `reference` into `$BOOKING_REFERENCE`.

## Pay for a booking

Use `tok_success` to confirm the booking:

```sh
curl -i -X POST "http://127.0.0.1:3000/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: attendee-1' \
  -d '{"paymentToken":"tok_success"}'
```

To exercise a declined payment, use a separate pending booking and send
`tok_declined`. The response is `402` with `PAYMENT_DECLINED`; the booking
remains `pending` and can be retried with `tok_success`. The API integration test
verifies the stored status after a decline.

## Cancel an unpaid booking

Use a separate pending booking; a paid booking cannot be cancelled in Build 4.

```sh
curl -i -X POST "http://127.0.0.1:3000/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H 'x-user-id: attendee-1'
```
