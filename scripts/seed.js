import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lstatSync } from 'node:fs';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

export const PRODUCTION_DB_PATH = '/data/craftlab.sqlite';

// These values are the original Build 10 sample definitions. Keep them stable:
// this script only inserts missing records and never corrects existing data.
export const BUILD_10_WORKSHOPS = [
  {
    id: 'seed-event',
    title: 'Lagos Makers Night',
    state: 'Lagos State',
    city: 'Ikeja',
    venue: 'CraftLab Studio',
    description: '',
    startsAt: '2027-02-10T18:00:00Z',
    tiers: [{ id: 'seed-general-tier', name: 'General', priceCents: 2500, capacity: 10 }],
  },
  {
    id: 'seed-abuja-tech-innovation-night',
    title: 'Abuja Tech & Innovation Night',
    state: 'Federal Capital Territory (FCT)',
    city: 'Abuja Municipal Area Council (AMAC)',
    venue: 'Abuja Innovation Hub',
    description: 'An evening for Abuja builders to share new technology, explore practical innovation, and make connections across the local tech community.',
    startsAt: '2027-02-20T16:00:00Z',
    tiers: [
      { id: 'seed-abuja-tech-standard', name: 'Standard', priceCents: 3000, capacity: 40 },
      { id: 'seed-abuja-tech-vip', name: 'VIP', priceCents: 5000, capacity: 15 },
    ],
  },
  {
    id: 'seed-port-harcourt-business-networking-night',
    title: 'Port Harcourt Business Networking Night',
    state: 'Rivers State',
    city: 'Port Harcourt',
    venue: 'Port Harcourt Conference Centre',
    description: 'A relaxed evening for Port Harcourt founders, professionals, and business owners to exchange ideas and build useful local connections.',
    startsAt: '2027-02-27T16:00:00Z',
    tiers: [
      { id: 'seed-port-harcourt-business-standard', name: 'Standard', priceCents: 2000, capacity: 35 },
      { id: 'seed-port-harcourt-business-vip', name: 'VIP', priceCents: 3500, capacity: 15 },
    ],
  },
];

function same(actual, expected) {
  return actual === expected;
}

function hasValidPasswordHash(encoded) {
  if (typeof encoded !== 'string') return false;
  const [scheme, saltText, hashText, ...extra] = encoded.split(':');
  if (scheme !== 'scrypt' || extra.length || !saltText || !hashText) return false;
  try {
    const salt = Buffer.from(saltText, 'base64url');
    const hash = Buffer.from(hashText, 'base64url');
    return salt.length === 16 && hash.length === 64
      && salt.toString('base64url') === saltText && hash.toString('base64url') === hashText;
  } catch {
    return false;
  }
}

function assertExistingEvent(event, workshop, organizerId) {
  const fields = {
    organizerId,
    title: workshop.title,
    city: workshop.city,
    venue: workshop.venue,
    description: workshop.description,
    startsAt: workshop.startsAt,
    status: 'published',
  };
  for (const [field, expected] of Object.entries(fields)) {
    if (!same(event[field], expected)) {
      throw new Error(`Workshop ${workshop.id} already exists with a different ${field}; no records were overwritten.`);
    }
  }
}

export async function seedBuild10Workshops({ repository, organizerId, organizerEmail }) {
  if (!repository) throw new Error('A repository is required.');
  if (!repository.database || typeof repository.database.exec !== 'function') {
    throw new Error('A SQLite repository with transaction support is required.');
  }

  let transactionStarted = false;
  try {
    repository.database.exec('BEGIN IMMEDIATE');
    transactionStarted = true;

    if ((!organizerId && !organizerEmail) || (organizerId && organizerEmail)) {
      throw new Error('Provide exactly one existing organizer ID or email.');
    }
    const organizer = organizerId
      ? await repository.findUserById(organizerId)
      : await repository.findUserByEmail(organizerEmail.trim().toLowerCase());
    if (!organizer || organizer.role !== 'organizer' || !hasValidPasswordHash(organizer.passwordHash)) {
      throw new Error('A matching organizer account with a valid password hash is required. No account was created.');
    }

    // Validate the whole catalog before inserting anything, so a later conflict
    // cannot leave an earlier subset newly written.
    for (const workshop of BUILD_10_WORKSHOPS) {
      const locationId = `seed-location-${workshop.id}`;
      const event = await repository.findEvent(workshop.id);
      const locationById = await repository.findLocation(locationId);
      if (!event && locationById) throw new Error(`Location ID ${locationId} is already in use; no records were overwritten.`);
      if (event && locationById && locationById.eventId !== workshop.id) {
        throw new Error(`Location ID ${locationId} is already in use; no records were overwritten.`);
      }
      if (event) {
        assertExistingEvent(event, workshop, organizer.id);
        const locations = await repository.listLocationsForEvent(workshop.id);
        if (locations.some((item) => item.id !== locationId)) {
          throw new Error(`Workshop ${workshop.id} has an unexpected location; no records were overwritten.`);
        }
        const location = locations.find((item) => item.id === locationId);
        if (location && (location.state !== workshop.state || location.city !== workshop.city || location.venue !== workshop.venue)) {
          throw new Error(`Workshop ${workshop.id} already has a different location; no records were overwritten.`);
        }
      }
      for (const tier of workshop.tiers) {
        const existingTier = await repository.findTier(tier.id);
        if (existingTier && (existingTier.eventId !== workshop.id || existingTier.locationId !== locationId || existingTier.name !== tier.name || existingTier.priceCents !== tier.priceCents || existingTier.capacity !== tier.capacity)) {
          throw new Error(`Ticket tier ${tier.id} already exists with different data; no records were overwritten.`);
        }
      }
    }

    for (const workshop of BUILD_10_WORKSHOPS) {
      const locationId = `seed-location-${workshop.id}`;
      const event = await repository.findEvent(workshop.id);
      let location;

      if (event) {
        const locations = await repository.listLocationsForEvent(workshop.id);
        location = locations.find((item) => item.id === locationId);
        if (!location) {
          location = await repository.insertLocation({
            id: locationId, eventId: workshop.id, state: workshop.state, city: workshop.city, venue: workshop.venue,
          });
        }
      } else {
        await repository.insertEvent({
          id: workshop.id,
          organizerId: organizer.id,
          title: workshop.title,
          city: workshop.city,
          venue: workshop.venue,
          description: workshop.description,
          startsAt: workshop.startsAt,
          status: 'published',
          state: workshop.state,
          locationId,
        });
        location = await repository.findLocation(locationId);
      }

      for (const tier of workshop.tiers) {
        if (await repository.findTier(tier.id)) continue;
        await repository.insertTier({ ...tier, eventId: workshop.id, locationId: location.id, sold: 0 });
      }
    }
    repository.database.exec('COMMIT');
    transactionStarted = false;
    return { workshopCount: BUILD_10_WORKSHOPS.length };
  } catch (error) {
    if (transactionStarted) {
      try {
        repository.database.exec('ROLLBACK');
      } catch {
        // Preserve the operation's original error if rollback also fails.
      }
    }
    throw error;
  }
}

export function parseSeedArguments(args) {
  let dbPath;
  let organizerEmail;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--db-path' && dbPath === undefined) dbPath = args[++index];
    else if (args[index] === '--organizer-email' && organizerEmail === undefined) organizerEmail = args[++index];
    else throw new Error('Usage: npm run seed:production -- --db-path /data/craftlab.sqlite --organizer-email ORGANIZER_EMAIL');
  }
  if (!dbPath || !organizerEmail) {
    throw new Error('Both --db-path and --organizer-email are required. Usage: npm run seed:production -- --db-path /data/craftlab.sqlite --organizer-email ORGANIZER_EMAIL');
  }
  if (dbPath !== PRODUCTION_DB_PATH || resolve(dbPath) !== PRODUCTION_DB_PATH) {
    throw new Error(`Refusing to seed: --db-path must be exactly ${PRODUCTION_DB_PATH}.`);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organizerEmail.trim())) {
    throw new Error('A valid organizer email address is required.');
  }
  return { dbPath: PRODUCTION_DB_PATH, organizerEmail: organizerEmail.trim().toLowerCase() };
}

async function main(args) {
  const options = parseSeedArguments(args);
  let dbStat;
  try {
    dbStat = lstatSync(options.dbPath);
  } catch {
    throw new Error(`Refusing to seed: the expected database file ${PRODUCTION_DB_PATH} does not exist.`);
  }
  if (!dbStat.isFile() || dbStat.isSymbolicLink()) {
    throw new Error(`Refusing to seed: ${PRODUCTION_DB_PATH} must be an existing regular file.`);
  }
  const repository = createSqliteRepository({ dbPath: options.dbPath });
  try {
    const result = await seedBuild10Workshops({ repository, organizerEmail: options.organizerEmail });
    process.stdout.write(`Seeded or verified ${result.workshopCount} Build 10 workshops.\n`);
  } finally {
    repository.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
