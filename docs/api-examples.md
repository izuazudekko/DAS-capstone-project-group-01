# Build 7 API examples

Start the server with `npm start`. Build 7 stores users and booking data in
SQLite and authenticates protected requests with bearer tokens.

Set a signing secret before starting:

```sh
TOKEN_SECRET='replace-with-a-long-random-secret' npm start
```

## Organizer accounts

Public signup creates attendee accounts only. This application does not provide
a public organizer-creation endpoint; organizer accounts must be provisioned
through a trusted administrative process. After provisioning, log in with that
account to receive an organizer token.

```sh
curl -i -X POST http://127.0.0.1:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"organizer@example.com","password":"password123"}'
```

Copy the returned `token` into `ORGANIZER_TOKEN`.

## Sign up as an attendee

```sh
curl -i -X POST http://127.0.0.1:3000/api/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"email":"attendee@example.com","password":"password123","role":"attendee"}'
```

Copy the returned `token` into `ATTENDEE_TOKEN`.

## Log in

```sh
curl -i -X POST http://127.0.0.1:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"attendee@example.com","password":"password123"}'
```

## Create, tier, and publish an event

```sh
curl -i -X POST http://127.0.0.1:3000/api/events \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"title":"Lagos Makers Night","city":"Lagos","venue":"CraftLab Studio","startsAt":"2027-02-10T18:00:00Z"}'
```

Copy the returned event `id` into `EVENT_ID`.

```sh
curl -i -X POST "http://127.0.0.1:3000/api/events/$EVENT_ID/tiers" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"name":"General","priceCents":2500,"capacity":10}'
```

Copy the returned tier `id` into `TIER_ID`.

```sh
curl -i -X POST "http://127.0.0.1:3000/api/events/$EVENT_ID/publish" \
  -H "Authorization: Bearer $ORGANIZER_TOKEN"
```

## Search public events

```sh
curl -i "http://127.0.0.1:3000/api/events?city=Lagos&maxPriceCents=3000&sort=date&onlyAvailable=true"
```

Get cities that currently have published workshops, then request public details
for an event without signing in:

```sh
curl -i http://127.0.0.1:3000/api/events/cities
curl -i http://127.0.0.1:3000/api/events/$EVENT_ID
```

Workshop search also matches the title, venue, city, description, and ticket
category names. Search terms can be combined with city, price, sorting, and
availability filters.

## Book and pay

```sh
curl -i -X POST http://127.0.0.1:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d "{\"tierId\":\"$TIER_ID\",\"quantity\":2}"
```

Copy the returned `reference` into `BOOKING_REFERENCE`.

```sh
curl -i -X POST "http://127.0.0.1:3000/api/bookings/$BOOKING_REFERENCE/pay" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"paymentToken":"tok_success"}'
```

## Read only your bookings

```sh
curl -i http://127.0.0.1:3000/api/bookings \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

## Cancel an unpaid booking

```sh
curl -i -X POST "http://127.0.0.1:3000/api/bookings/$BOOKING_REFERENCE/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```
