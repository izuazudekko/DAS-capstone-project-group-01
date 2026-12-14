import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';

describe('Build 10 multi-location workshops', () => {
  let app;
  let baseUrl;
  let organizerToken;
  let attendeeToken;
  let event;
  let locations;

  before(async () => {
    app = createApp({ tokenSecret: 'location-test-secret', ticketSecret: 'location-ticket-secret', demoPaymentsEnabled: true });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
    for (const [id, role] of [['location-organizer', 'organizer'], ['location-attendee', 'attendee'], ['location-staff', 'staff']]) {
      await app.repository.insertUser({ id, email: `${id}@example.com`, name: id, role, passwordHash: '', createdAt: new Date().toISOString() });
    }
    organizerToken = signToken({ sub: 'location-organizer', role: 'organizer' }, { secret: 'location-test-secret' });
    attendeeToken = signToken({ sub: 'location-attendee', role: 'attendee' }, { secret: 'location-test-secret' });
    event = (await request('/api/events', { method: 'POST', token: organizerToken, body: {
      title: 'One Workshop, Three Cities', state: 'Lagos State', city: 'Ikeja', venue: 'CraftLab Lagos', startsAt: '2027-05-10T18:00:00Z',
    } })).body;
    const lagos = event.locations[0];
    const fct = (await request(`/api/events/${event.id}/locations`, { method: 'POST', token: organizerToken, body: {
      state: 'Federal Capital Territory (FCT)', city: 'Abuja Municipal Area Council (AMAC)', venue: 'CraftLab Abuja',
    } })).body;
    const rivers = (await request(`/api/events/${event.id}/locations`, { method: 'POST', token: organizerToken, body: {
      state: 'Rivers State', city: 'Port Harcourt', venue: 'CraftLab Rivers',
    } })).body;
    locations = [lagos, fct, rivers];
    const definitions = [
      [['Standard', 2500, 50], ['VIP', 4000, 20]],
      [['Standard', 3000, 40], ['VIP', 5000, 15]],
      [['Standard', 2000, 35], ['VIP', 3500, 15]],
    ];
    for (let index = 0; index < locations.length; index += 1) {
      for (const [name, priceCents, capacity] of definitions[index]) {
        await request(`/api/locations/${locations[index].id}/tiers`, {
          method: 'POST', token: organizerToken, body: { name, priceCents, capacity },
        });
      }
    }
    await request(`/api/events/${event.id}/publish`, { method: 'POST', token: organizerToken });
    await request(`/api/events/${event.id}/staff`, { method: 'POST', token: organizerToken, body: { staffUserId: 'location-staff' } });
  });

  after(async () => { await new Promise((resolve) => app.server.close(resolve)); });

  async function request(path, { method = 'GET', token, body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }

  it('offers one event with independent location tiers, prices, and capacities', async () => {
    const result = await request(`/api/events/${event.id}`);
    assert.equal(result.body.locations.length, 3);
    assert.deepEqual(result.body.locations.map((item) => item.tiers.map(({ name, priceCents, capacity }) => ({ name, priceCents, capacity }))), [
      [{ name: 'Standard', priceCents: 2500, capacity: 50 }, { name: 'VIP', priceCents: 4000, capacity: 20 }],
      [{ name: 'Standard', priceCents: 3000, capacity: 40 }, { name: 'VIP', priceCents: 5000, capacity: 15 }],
      [{ name: 'Standard', priceCents: 2000, capacity: 35 }, { name: 'VIP', priceCents: 3500, capacity: 15 }],
    ]);
  });

  it('searches a single workshop by state and city together', async () => {
    const result = await request('/api/events?state=Rivers%20State&city=Port%20Harcourt&maxPriceCents=2000');
    assert.equal(result.body.total, 1);
    assert.equal(result.body.events[0].id, event.id);
    const mismatch = await request('/api/events?state=Rivers%20State&city=Ikeja');
    assert.equal(mismatch.body.total, 0);
  });

  it('books the selected location at its tier price and confirms it in tickets and check-in', async () => {
    const workshop = (await request(`/api/events/${event.id}`)).body;
    const location = workshop.locations[1];
    const tier = location.tiers.find((item) => item.name === 'VIP');
    const booking = await request('/api/bookings', { method: 'POST', token: attendeeToken, body: {
      locationId: location.id, tierId: tier.id, quantity: 2,
    } });
    assert.equal(booking.body.amountCents, 10000);
    assert.equal(booking.body.location.city, 'Abuja Municipal Area Council (AMAC)');
    const paid = await request(`/api/bookings/${booking.body.reference}/pay`, { method: 'POST', token: attendeeToken, body: { paymentToken: 'tok_success' } });
    assert.equal(paid.body.location.state, 'Federal Capital Territory (FCT)');
    const tickets = await request('/api/bookings', { token: attendeeToken });
    assert.equal(tickets.body[0].location.id, location.id);
    const admitted = await app.checkinService.checkIn(event.id, paid.body.ticketCode, 'location-staff');
    assert.equal(admitted.location.city, location.city);
  });

  it('keeps inventory independent and prevents overselling within a location category', async () => {
    const workshop = (await request(`/api/events/${event.id}`)).body;
    const lagosTier = workshop.locations[0].tiers[0];
    const results = await Promise.all(Array.from({ length: 50 }, (_, index) =>
      app.bookingService.book(`parallel-attendee-${index}`, { locationId: locations[0].id, tierId: lagosTier.id, quantity: 2 })
        .then(() => 'booked', (error) => error.code)));
    assert.equal(results.filter((result) => result === 'booked').length, 25);
    const updated = (await request(`/api/events/${event.id}`)).body.locations;
    assert.equal(updated[0].tiers[0].sold, 50);
    assert.equal(updated[0].tiers[0].seatsLeft, 0);
    assert.equal(updated[1].tiers[0].sold, 0);
    assert.equal(updated[1].tiers[0].seatsLeft, 40);
    assert.equal(updated[2].tiers[0].sold, 0);
  });
});
