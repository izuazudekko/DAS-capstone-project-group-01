[12/9/2026 12:24 PM] Mike Olaoye: git checkout docs/build-6
[12/9/2026 12:28 PM] Mike Olaoye: # Build 6: Frontend on mock data

Build 6 adds a browser frontend that runs entirely on mock data. The server, HTTP routes, application services and SQLite repository are unchanged, and the page makes no API calls yet.

## Frontend files

- Page: public/index.html
- Logic: public/app.js
- Mock data: public/data.js
- Styles: public/styles.css (existing) and public/app.css (new)

## Mock data

public/data.js exports four workshops. Each has an id, title, city, venue, startsAt, description and a list of ticket tiers. Each tier has an id, name, priceCents, capacity and sold.

priceCents matches the API field name and holds whole kobo (100 kobo = ₦1.00), never decimals. The page divides by 100 only to display naira. One workshop is sold out so that case can be seen. Bookings change the mock data in memory only, so a reload resets it.

## Workshop listing

Each workshop is a card showing title, venue, city, starting price, date and seats left. Book seats opens checkout. A workshop with no seats left shows Sold out and its button is disabled.

## Search, filtering and sorting

- Search matches the workshop title or venue
- City filter: All cities, Lagos or Abuja
- Maximum price in naira, converted to kobo for the comparison
- Only with seats left hides sold-out workshops
- Sort by date or by price (lowest first)

The list updates as the filters change, with a count of workshops found.

## Ticket selection

Each tier is a radio option showing its price and seats left. A sold-out tier cannot be selected. Quantity must be between 1 and the smaller of the seats left and 10. The total updates when the tier or quantity changes.

## Checkout and countdown

Checkout holds the seats for 10 minutes with a live mm:ss countdown. At zero the form is disabled and a Start again button reopens checkout with a fresh timer.

## Mock payment validation

No real payment is taken. The form checks:

- Name on card is not empty
- Card number is 16 digits and passes the Luhn check
- Expiry is MM/YY and in the future
- CVV is exactly 3 digits
- Seat quantity is within the allowed range

Errors are listed above the Pay now button, invalid fields are marked, and focus moves to the first one. The mock decline card 4000 0000 0000 0002 shows a declined message and creates no booking.

## Booking confirmation

A successful payment shows a reference such as CL-AB12CD, the quantity, tier, workshop and total paid. The tier's sold count increases and the list refreshes with the new seats left.

## Accessibility

- Skip link to the workshop list
- Every form field has a label
- Screen reader announcements for results, the hold and confirmation
- Errors are announced when they appear
- Visible keyboard focus

## Verification

Run npm start and open http://127.0.0.1:3000. Test the filters, then book with card 4242 4242 4242 4242, expiry 12/28 and any 3-digit CVV. Run npm test to confirm the existing tests pass.