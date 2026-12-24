import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { BUILD_10_WORKSHOPS, parseSeedArguments, PRODUCTION_DB_PATH, seedBuild10Workshops } from '../scripts/seed.js';

const directories = [];
function repositoryForTest() {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'craftlab-build10-seed-'));
  directories.push(directory);
  return createSqliteRepository({ dbPath: path.join(directory, 'craftlab.sqlite') });
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

async function addOrganizer(repository, overrides = {}) {
  return repository.insertUser({
    id: 'real-organizer', email: 'organizer@example.test', name: 'Existing Organizer',
    role: 'organizer', passwordHash: `scrypt:${Buffer.alloc(16).toString('base64url')}:${Buffer.alloc(64).toString('base64url')}`, createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  });
}

describe('Build 10 production workshop seeding', () => {
  it('retains the three original workshop definitions', () => {
    assert.deepEqual(BUILD_10_WORKSHOPS.map(({ id, title }) => [id, title]), [
      ['seed-event', 'Lagos Makers Night'],
      ['seed-abuja-tech-innovation-night', 'Abuja Tech & Innovation Night'],
      ['seed-port-harcourt-business-networking-night', 'Port Harcourt Business Networking Night'],
    ]);
    assert.deepEqual(BUILD_10_WORKSHOPS.map(({ state, city, venue }) => [state, city, venue]), [
      ['Lagos State', 'Ikeja', 'CraftLab Studio'],
      ['Federal Capital Territory (FCT)', 'Abuja Municipal Area Council (AMAC)', 'Abuja Innovation Hub'],
      ['Rivers State', 'Port Harcourt', 'Port Harcourt Conference Centre'],
    ]);
    assert.deepEqual(BUILD_10_WORKSHOPS.map(({ tiers }) => tiers.map(({ priceCents, capacity }) => [priceCents, capacity])), [
      [[2500, 10]], [[3000, 40], [5000, 15]], [[2000, 35], [3500, 15]],
    ]);
    assert.equal(BUILD_10_WORKSHOPS[1].description, 'An evening for Abuja builders to share new technology, explore practical innovation, and make connections across the local tech community.');
    assert.equal(BUILD_10_WORKSHOPS[2].description, 'A relaxed evening for Port Harcourt founders, professionals, and business owners to exchange ideas and build useful local connections.');
  });

  it('inserts all three workshops for an existing valid organizer and is idempotent', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    assert.deepEqual(await seedBuild10Workshops({ repository, organizerEmail: 'ORGANIZER@example.test' }), { workshopCount: 3 });
    const before = await Promise.all(BUILD_10_WORKSHOPS.map(async (workshop) => ({
      event: await repository.findEvent(workshop.id),
      locations: await repository.listLocationsForEvent(workshop.id),
      tiers: await repository.listTiersForEvent(workshop.id),
    })));
    assert.equal((await repository.listEvents()).length, 3);
    assert.deepEqual(before.map(({ event }) => event.organizerId), ['real-organizer', 'real-organizer', 'real-organizer']);
    assert.deepEqual(before.map(({ tiers }) => tiers.map(({ priceCents, capacity }) => [priceCents, capacity])), [
      [[2500, 10]], [[3000, 40], [5000, 15]], [[2000, 35], [3500, 15]],
    ]);

    await seedBuild10Workshops({ repository, organizerId: 'real-organizer' });
    const after = await Promise.all(BUILD_10_WORKSHOPS.map(async (workshop) => ({
      event: await repository.findEvent(workshop.id),
      locations: await repository.listLocationsForEvent(workshop.id),
      tiers: await repository.listTiersForEvent(workshop.id),
    })));
    assert.deepEqual(after, before);
    assert.equal((await repository.listEvents()).length, 3);
    repository.close();
  });

  it('requires an existing organizer with a nonempty password hash and creates no user', async () => {
    const repository = repositoryForTest();
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'missing' }), /valid password hash/);
    await repository.insertUser({ id: 'no-hash', email: 'nohash@example.test', role: 'organizer', passwordHash: '' });
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'no-hash' }), /valid password hash/);
    await repository.insertUser({ id: 'bad-hash', email: 'badhash@example.test', role: 'organizer', passwordHash: 'scrypt:not-a-salt:not-a-hash' });
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'bad-hash' }), /valid password hash/);
    await repository.insertUser({ id: 'attendee', email: 'attendee@example.test', role: 'attendee', passwordHash: 'hash' });
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'attendee' }), /valid password hash/);
    assert.equal((await repository.findUserByEmail('organizer@craftlab.local')), undefined);
    assert.equal((await repository.listEvents()).length, 0);
    repository.close();
  });

  it('leaves unrelated existing workshops, inventory, bookings, and account data unchanged', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    await repository.insertUser({ id: 'existing-attendee', email: 'attendee@example.test', role: 'attendee', passwordHash: 'attendee-hash' });
    await repository.insertEvent({ id: 'existing-event', organizerId: 'real-organizer', title: 'Keep this workshop', city: 'Yaba', venue: 'Existing venue', description: 'Keep description', startsAt: '2027-01-01T00:00:00Z', status: 'published' });
    await repository.insertTier({ id: 'existing-tier', eventId: 'existing-event', name: 'Existing', priceCents: 1234, capacity: 8, sold: 2 });
    await repository.insertBooking({ id: 'existing-booking', reference: 'KEEP-BOOKING', userId: 'existing-attendee', eventId: 'existing-event', tierId: 'existing-tier', quantity: 2, amountCents: 2468, status: 'paid', createdAt: '2026-01-02T00:00:00.000Z' });
    const eventBefore = await repository.findEvent('existing-event');
    const tierBefore = await repository.findTier('existing-tier');
    const bookingBefore = await repository.findBookingByReference('KEEP-BOOKING');
    const userBefore = await repository.findUserById('existing-attendee');

    await seedBuild10Workshops({ repository, organizerId: 'real-organizer' });
    assert.deepEqual(await repository.findEvent('existing-event'), eventBefore);
    assert.deepEqual(await repository.findTier('existing-tier'), tierBefore);
    assert.deepEqual(await repository.findBookingByReference('KEEP-BOOKING'), bookingBefore);
    assert.deepEqual(await repository.findUserById('existing-attendee'), userBefore);
    repository.close();
  });

  it('fails closed when a stable workshop ID already contains different data', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    await repository.insertEvent({ id: 'seed-event', organizerId: 'real-organizer', title: 'User workshop', city: 'Lagos', venue: 'Keep', description: 'Keep', startsAt: '2027-02-10T18:00:00Z', status: 'published' });
    const existing = await repository.findEvent('seed-event');
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'real-organizer' }), /different title/);
    assert.deepEqual(await repository.findEvent('seed-event'), existing);
    assert.equal((await repository.listEvents()).length, 1);
    repository.close();
  });

  it('rolls back all new workshops, locations, and tiers after an injected insert failure', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    const insertTier = repository.insertTier.bind(repository);
    let tierInsertCount = 0;
    const injectedError = new Error('injected tier insert failure');
    repository.insertTier = async (...args) => {
      tierInsertCount += 1;
      if (tierInsertCount === 2) throw injectedError;
      return insertTier(...args);
    };

    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'real-organizer' }), (error) => error === injectedError);
    assert.equal((await repository.listEvents()).length, 0);
    for (const workshop of BUILD_10_WORKSHOPS) {
      assert.deepEqual(await repository.listLocationsForEvent(workshop.id), []);
      assert.deepEqual(await repository.listTiersForEvent(workshop.id), []);
    }
    assert.equal((await repository.findUserById('real-organizer')).role, 'organizer');
    repository.close();
  });

  it('rejects an existing event with the wrong location relationship without changing it', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    const workshop = BUILD_10_WORKSHOPS[0];
    await repository.insertEvent({
      id: workshop.id, organizerId: 'real-organizer', title: workshop.title,
      city: workshop.city, venue: workshop.venue, description: workshop.description,
      startsAt: workshop.startsAt, status: 'published', state: workshop.state,
      locationId: 'existing-wrong-location',
    });
    const eventBefore = await repository.findEvent(workshop.id);
    const locationsBefore = await repository.listLocationsForEvent(workshop.id);
    const tiersBefore = await repository.listTiersForEvent(workshop.id);

    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'real-organizer' }), /unexpected location/);
    assert.deepEqual(await repository.findEvent(workshop.id), eventBefore);
    assert.deepEqual(await repository.listLocationsForEvent(workshop.id), locationsBefore);
    assert.deepEqual(await repository.listTiersForEvent(workshop.id), tiersBefore);
    assert.equal((await repository.listEvents()).length, 1);
    repository.close();
  });

  it('preserves sold quantities for existing seeded tiers on rerun', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    await seedBuild10Workshops({ repository, organizerId: 'real-organizer' });
    for (const [index, workshop] of BUILD_10_WORKSHOPS.entries()) {
      for (const [tierIndex, tier] of workshop.tiers.entries()) {
        const existing = await repository.findTier(tier.id);
        await repository.updateTier({ ...existing, sold: index + tierIndex + 1 });
      }
    }
    const soldBefore = await Promise.all(BUILD_10_WORKSHOPS.flatMap(({ tiers }) => tiers.map(async ({ id }) => (await repository.findTier(id)).sold)));

    await seedBuild10Workshops({ repository, organizerId: 'real-organizer' });
    const soldAfter = await Promise.all(BUILD_10_WORKSHOPS.flatMap(({ tiers }) => tiers.map(async ({ id }) => (await repository.findTier(id)).sold)));
    assert.deepEqual(soldAfter, soldBefore);
    repository.close();
  });

  it('does not start a nested transaction or roll back a caller transaction', async () => {
    const repository = repositoryForTest();
    await addOrganizer(repository);
    repository.database.exec('BEGIN IMMEDIATE');
    await assert.rejects(seedBuild10Workshops({ repository, organizerId: 'real-organizer' }), /transaction within a transaction/);
    assert.equal(repository.database.isTransaction, true);
    assert.equal((await repository.listEvents()).length, 0);
    repository.database.exec('ROLLBACK');
    repository.close();
  });

  it('requires explicit CLI arguments and accepts only the Railway production path', () => {
    assert.deepEqual(parseSeedArguments(['--db-path', PRODUCTION_DB_PATH, '--organizer-email', 'organizer@example.test']), {
      dbPath: PRODUCTION_DB_PATH, organizerEmail: 'organizer@example.test',
    });
    assert.throws(() => parseSeedArguments(['--organizer-email', 'organizer@example.test']), /required/);
    assert.throws(() => parseSeedArguments(['--db-path', '/tmp/local.sqlite', '--organizer-email', 'organizer@example.test']), /must be exactly/);
    assert.throws(() => parseSeedArguments(['--db-path', PRODUCTION_DB_PATH, '--organizer-email', 'bad-email']), /valid organizer email/);
    assert.throws(() => parseSeedArguments(['--db-path', PRODUCTION_DB_PATH, '--organizer-email', 'organizer@example.test', '--unknown']), /Usage/);
  });
});
