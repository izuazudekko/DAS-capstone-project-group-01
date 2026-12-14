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
    city: 'Ikeja',
    venue: 'CraftLab Studio',
    startsAt: '2027-02-10T18:00:00Z',
    status: 'published',
  });
}

// Correct the existing Build 10 location in place. Never touch its tiers or bookings.
const lagosEvent = await repository.findEvent(eventId);
const lagosLocations = await repository.listLocationsForEvent(eventId);
if (lagosLocations.length) {
  await repository.updateLocation({
    ...lagosLocations[0],
    state: 'Lagos State',
    city: 'Ikeja',
    venue: 'CraftLab Studio',
  });
} else {
  await repository.insertLocation({
    id: `seed-location-${eventId}`,
    eventId,
    state: 'Lagos State',
    city: 'Ikeja',
    venue: 'CraftLab Studio',
  });
}
if (lagosEvent && (lagosEvent.city !== 'Ikeja' || lagosEvent.venue !== 'CraftLab Studio')) {
  await repository.updateEvent({ ...lagosEvent, city: 'Ikeja', venue: 'CraftLab Studio' });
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

const additionalWorkshops = [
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

for (const workshop of additionalWorkshops) {
  let event = await repository.findEvent(workshop.id);
  if (!event) {
    event = await repository.insertEvent({
      id: workshop.id,
      organizerId,
      title: workshop.title,
      city: workshop.city,
      venue: workshop.venue,
      description: workshop.description,
      startsAt: workshop.startsAt,
      status: 'published',
      state: workshop.state,
      locationId: `seed-location-${workshop.id}`,
    });
  }

  let [location] = await repository.listLocationsForEvent(workshop.id);
  if (!location) {
    location = await repository.insertLocation({
      id: `seed-location-${workshop.id}`,
      eventId: workshop.id,
      state: workshop.state,
      city: workshop.city,
      venue: workshop.venue,
    });
  }

  for (const tier of workshop.tiers) {
    if (!(await repository.findTier(tier.id))) {
      await repository.insertTier({
        ...tier,
        eventId: workshop.id,
        locationId: location.id,
        sold: 0,
      });
    }
  }
}

console.log(`Seed complete: ${eventId} and ${additionalWorkshops.map(({ id }) => id).join(', ')}`);
console.log(`Database: ${process.env.DB_PATH ?? DEFAULT_DB_PATH}`);
repository.close();
