import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/http/app.js';
import { signToken } from '../src/lib/token.js';

describe('Build 10 public workshop discovery', () => {
  let app;
  let baseUrl;
  let organizerToken;
  let liveEvents;

  before(async () => {
    app = createApp({
      tokenSecret: 'build10-login-secret',
      ticketSecret: 'build10-ticket-secret',
    });
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
    organizerToken = signToken({
      sub: 'build10-organizer',
      role: 'organizer',
      email: 'organizer@example.com',
    }, { secret: 'build10-login-secret' });

    await app.repository.insertUser({
      id: 'build10-organizer',
      email: 'organizer@example.com',
      name: 'Amina Workshop Lead',
      role: 'organizer',
      passwordHash: '',
      createdAt: new Date().toISOString(),
    });

    liveEvents = [];
    for (const [title, city, venue, description, price, capacity, sold] of [
      ['Pottery for Beginners', 'Ibadan', 'Clay House', 'Hands-on wheel throwing class', 3000, 8, 2],
      ['Enugu Woodcraft', 'Enugu', 'Oak Studio', 'Introductory woodworking class', 2500, 4, 4],
      ['Port Harcourt Electronics', 'Port Harcourt', 'Rivers Tech Lab', 'Arduino and sensors', 5000, 10, 0],
    ]) {
      const event = await request('/api/events', {
        method: 'POST',
        token: organizerToken,
        body: { title, city, venue, description, startsAt: '2027-07-10T10:00:00Z' },
      });
      const tier = await request(`/api/events/${event.body.id}/tiers`, {
        method: 'POST',
        token: organizerToken,
        body: { name: `${city} General`, priceCents: price, capacity },
      });
      await app.repository.updateTier({ ...tier.body, sold });
      await request(`/api/events/${event.body.id}/publish`, {
        method: 'POST',
        token: organizerToken,
      });
      liveEvents.push({ ...event.body, tierId: tier.body.id });
    }

    await request('/api/events', {
      method: 'POST',
      token: organizerToken,
      body: {
        title: 'Unpublished Kano workshop',
        city: 'Kano',
        venue: 'Draft venue',
        startsAt: '2027-07-11T10:00:00Z',
      },
    });
  });

  after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
  });

  async function request(path, { method = 'GET', token, body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }

  it('derives location options from published database workshops only', async () => {
    const response = await request('/api/events/cities');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, ['Enugu', 'Ibadan', 'Port Harcourt']);
  });

  it('searches title, venue, city, description and ticket keywords', async () => {
    for (const term of ['Beginners', 'Clay House', 'Ibadan', 'wheel throwing', 'Ibadan General']) {
      const result = await request(`/api/events?q=${encodeURIComponent(term)}`);
      assert.equal(result.status, 200, term);
      assert.equal(result.body.events.length, 1, term);
      assert.equal(result.body.events[0].title, 'Pottery for Beginners', term);
    }
  });

  it('combines city, price, availability and sorting filters', async () => {
    const result = await request(
      '/api/events?city=Ibadan&maxPriceCents=3000&onlyAvailable=true&sort=price',
    );
    assert.equal(result.status, 200);
    assert.equal(result.body.events.length, 1);
    assert.equal(result.body.events[0].city, 'Ibadan');

    const noMatches = await request('/api/events?city=Ibadan&maxPriceCents=1000');
    assert.equal(noMatches.status, 200);
    assert.equal(noMatches.body.events.length, 0);
  });

  it('returns public details with description, organizer and ticket availability', async () => {
    const response = await request(`/api/events/${liveEvents[0].id}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.description, 'Hands-on wheel throwing class');
    assert.equal(response.body.organizer.name, 'Amina Workshop Lead');
    assert.equal(response.body.tiers[0].name, 'Ibadan General');
    assert.equal(response.body.tiers[0].priceCents, 3000);
    assert.equal(response.body.tiers[0].seatsLeft, 6);
  });

  it('keeps unpublished workshops private while allowing signed-out browsing', async () => {
    const listing = await request('/api/events');
    assert.equal(listing.status, 200);
    assert.equal(listing.body.events.some((event) => event.title.includes('Unpublished')), false);
    const hidden = await request(`/api/events/${'missing-draft'}`);
    assert.equal(hidden.status, 404);
  });
});
