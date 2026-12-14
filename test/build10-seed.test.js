import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createApp } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';

describe('Build 10 demonstration workshop seed data', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'craftlab-build10-seed-'));
  const dbPath = path.join(directory, 'craftlab.sqlite');
  let app;
  let baseUrl;
  let attendeeToken;

  before(async () => {
    const existing = createSqliteRepository({ dbPath });
    await existing.insertUser({
      id: 'seed-organizer', email: 'organizer@craftlab.local', name: 'Existing Workshop Organizer',
      role: 'organizer', passwordHash: 'existing-hash', createdAt: '2026-01-01T00:00:00.000Z',
    });
    await existing.insertUser({
      id: 'seed-attendee', email: 'attendee@craftlab.local', name: 'Existing Attendee',
      role: 'attendee', passwordHash: 'attendee-hash', createdAt: '2026-01-01T00:00:00.000Z',
    });
    await existing.insertEvent({
      id: 'seed-event', organizerId: 'seed-organizer', title: 'Lagos Makers Night',
      city: 'Lagos', venue: 'CraftLab Studio', description: '', startsAt: '2027-02-10T18:00:00Z', status: 'published',
    });
    await existing.insertTier({
      id: 'seed-general-tier', eventId: 'seed-event', name: 'General', priceCents: 2500,
      capacity: 10, sold: 2,
    });
    await existing.insertBooking({
      id: 'existing-lagos-booking', reference: 'WK-KEEP-BOOKING', userId: 'seed-attendee',
      eventId: 'seed-event', tierId: 'seed-general-tier', quantity: 2, amountCents: 5000,
      status: 'paid', createdAt: '2026-01-02T00:00:00.000Z',
    });
    existing.close();

    const seedScript = path.resolve('scripts/seed.js');
    execFileSync(process.execPath, [seedScript], { env: { ...process.env, DB_PATH: dbPath } });
    execFileSync(process.execPath, [seedScript], { env: { ...process.env, DB_PATH: dbPath } });
    app = createApp({ dbPath, tokenSecret: 'seed-test-secret', ticketSecret: 'seed-ticket-secret', demoPaymentsEnabled: true });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
    await app.repository.insertUser({
      id: 'seed-test-attendee', email: 'seed-test-attendee@example.com', name: 'Seed Test Attendee',
      role: 'attendee', passwordHash: '', createdAt: new Date().toISOString(),
    });
    await app.repository.insertUser({
      id: 'seed-test-staff', email: 'seed-test-staff@example.com', name: 'Seed Test Staff',
      role: 'staff', passwordHash: '', createdAt: new Date().toISOString(),
    });
    await app.repository.assignStaffToEvent('seed-abuja-tech-innovation-night', 'seed-test-staff');
    await app.repository.assignStaffToEvent('seed-port-harcourt-business-networking-night', 'seed-test-staff');
    attendeeToken = signToken({ sub: 'seed-test-attendee', role: 'attendee' }, { secret: 'seed-test-secret' });
  });

  after(async () => {
    if (app) {
      await new Promise((resolve) => app.server.close(resolve));
      app.repository.close();
    }
    rmSync(directory, { recursive: true, force: true });
  });

  async function request(url, { method = 'GET', token, body } = {}) {
    const response = await fetch(`${baseUrl}${url}`, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }

  it('seeds three separate public workshops once and corrects Lagos to Ikeja', async () => {
    const listing = await request('/api/events');
    assert.equal(listing.body.total, 3);
    const titles = listing.body.events.map((event) => event.title).sort();
    assert.deepEqual(titles, [
      'Abuja Tech & Innovation Night',
      'Lagos Makers Night',
      'Port Harcourt Business Networking Night',
    ]);

    const lagos = listing.body.events.find((event) => event.title === 'Lagos Makers Night');
    assert.equal(lagos.locations[0].city, 'Ikeja');
    assert.equal(lagos.locations[0].state, 'Lagos State');
    assert.equal(lagos.locations[0].venue, 'CraftLab Studio');
    assert.deepEqual((await request('/api/events/cities')).body, ['Abuja Municipal Area Council (AMAC)', 'Ikeja', 'Port Harcourt']);
    assert.equal((await request('/api/events?state=Lagos%20State&city=Ikeja')).body.events[0].id, 'seed-event');
    assert.equal((await request('/api/events?q=Ikeja')).body.events[0].id, 'seed-event');
    assert.equal((await app.repository.findUserById('seed-organizer')).name, 'Existing Workshop Organizer');
    assert.equal((await app.repository.findBookingByReference('WK-KEEP-BOOKING')).status, 'paid');
    assert.equal((await app.repository.findTier('seed-general-tier')).sold, 2);
  });

  it('discovers both additional workshops by name/state/city with independent prices and capacities', async () => {
    const cases = [
      {
        id: 'seed-abuja-tech-innovation-night',
        title: 'Abuja Tech & Innovation Night',
        state: 'Federal Capital Territory (FCT)',
        city: 'Abuja Municipal Area Council (AMAC)',
        venue: 'Abuja Innovation Hub',
        prices: [3000, 5000],
        capacities: [40, 15],
      },
      {
        id: 'seed-port-harcourt-business-networking-night',
        title: 'Port Harcourt Business Networking Night',
        state: 'Rivers State',
        city: 'Port Harcourt',
        venue: 'Port Harcourt Conference Centre',
        prices: [2000, 3500],
        capacities: [35, 15],
      },
    ];

    for (const sample of cases) {
      const byTitle = await request(`/api/events?q=${encodeURIComponent(sample.title)}`);
      assert.equal(byTitle.body.events.length, 1);
      assert.equal(byTitle.body.events[0].id, sample.id);
      for (const filter of [`state=${encodeURIComponent(sample.state)}`, `city=${encodeURIComponent(sample.city)}`]) {
        const discovered = await request(`/api/events?${filter}`);
        assert.ok(discovered.body.events.some((event) => event.id === sample.id), filter);
      }

      const details = await request(`/api/events/${sample.id}`);
      assert.equal(details.status, 200);
      assert.equal(details.body.description.length > 0, true);
      assert.equal(details.body.locations.length, 1);
      assert.equal(details.body.locations[0].state, sample.state);
      assert.equal(details.body.locations[0].city, sample.city);
      assert.equal(details.body.locations[0].venue, sample.venue);
      assert.deepEqual(details.body.locations[0].tiers.map((tier) => tier.priceCents), sample.prices);
      assert.deepEqual(details.body.locations[0].tiers.map((tier) => tier.capacity), sample.capacities);
    }
  });

  it('books, pays, generates a ticket, and verifies the ticket at its saved location', async () => {
    for (const [eventId, locationId, tierId, amountCents, city] of [
      ['seed-abuja-tech-innovation-night', 'seed-location-seed-abuja-tech-innovation-night', 'seed-abuja-tech-vip', 5000, 'Abuja Municipal Area Council (AMAC)'],
      ['seed-port-harcourt-business-networking-night', 'seed-location-seed-port-harcourt-business-networking-night', 'seed-port-harcourt-business-standard', 2000, 'Port Harcourt'],
    ]) {
      const booking = await request('/api/bookings', {
        method: 'POST', token: attendeeToken,
        body: { locationId, tierId, quantity: 1 },
      });
      assert.equal(booking.status, 201);
      assert.equal(booking.body.eventId, eventId);
      assert.equal(booking.body.amountCents, amountCents);
      assert.equal(booking.body.location.city, city);

      const paid = await request(`/api/bookings/${booking.body.reference}/pay`, {
        method: 'POST', token: attendeeToken, body: { paymentToken: 'tok_success' },
      });
      assert.equal(paid.status, 200);
      assert.ok(paid.body.ticketCode);
      assert.equal(paid.body.location.city, city);
      const verified = await app.checkinService.checkIn(eventId, paid.body.ticketCode, 'seed-test-staff');
      assert.equal(verified.location.city, city);
    }
  });

  it('can be rerun after booking without resetting sold seats or creating extra records', async () => {
    execFileSync(process.execPath, [path.resolve('scripts/seed.js')], { env: { ...process.env, DB_PATH: dbPath } });
    const events = await app.repository.listEvents();
    assert.equal(events.length, 3);
    const bookings = await app.repository.listBookingsForUser('seed-test-attendee');
    assert.equal(bookings.length, 2);
    for (const eventId of ['seed-abuja-tech-innovation-night', 'seed-port-harcourt-business-networking-night']) {
      const tiers = await app.repository.listTiersForEvent(eventId);
      assert.equal(tiers.length, 2);
      assert.equal(tiers.reduce((sum, tier) => sum + tier.sold, 0), 1);
    }
  });
});
