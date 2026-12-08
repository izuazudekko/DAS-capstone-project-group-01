import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { DEFAULT_DB_PATH } from '../src/db/connection.js';

const repository = createSqliteRepository({
  dbPath: process.env.DB_PATH ?? DEFAULT_DB_PATH,
});

const organizerId = 'seed-organizer';
const attendeeId = 'seed-attendee';
const eventId = 'seed-event';
const tierId = 'seed-general-tier';

if (!(await repository.findUserById(organizerId))) {
  await repository.insertUser({
    id: organizerId,
    email: 'organizer@craftlab.local',
    name: 'Seed Organizer',
    role: 'organizer',
  });
}

if (!(await repository.findUserById(attendeeId))) {
  await repository.insertUser({
    id: attendeeId,
    email: 'attendee@craftlab.local',
    name: 'Seed Attendee',
    role: 'attendee',
  });
}

if (!(await repository.findEvent(eventId))) {
  await repository.insertEvent({
    id: eventId,
    organizerId,
    title: 'Lagos Makers Night',
    city: 'Lagos',
    venue: 'CraftLab Studio',
    startsAt: '2027-02-10T18:00:00Z',
    status: 'published',
  });
}

if (!(await repository.findTier(tierId))) {
  await repository.insertTier({
    id: tierId,
    eventId,
    name: 'General',
    priceCents: 2500,
    capacity: 10,
    sold: 0,
  });
}

console.log(`Seed complete: ${eventId}`);
console.log(`Database: ${process.env.DB_PATH ?? DEFAULT_DB_PATH}`);
repository.close();
