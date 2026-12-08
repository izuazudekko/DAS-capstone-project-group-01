import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';

const repository = createSqliteRepository({ dbPath: ':memory:' });

await repository.insertEvent({
  id: 'last-seat-event',
  organizerId: 'last-seat-organizer',
  title: 'One Seat Demo',
  city: 'Lagos',
  venue: 'CraftLab Demo',
  startsAt: '2027-02-10T18:00:00Z',
  status: 'published',
});

await repository.insertTier({
  id: 'last-seat-tier',
  eventId: 'last-seat-event',
  name: 'Last Seat',
  priceCents: 2500,
  capacity: 1,
  sold: 0,
});

const bookingService = createBookingService({
  repository,
  paymentGateway: createMockPaymentGateway(),
});

const results = await Promise.all(
  Array.from({ length: 50 }, (_, index) =>
    bookingService.book(`attendee-${index + 1}`, {
      tierId: 'last-seat-tier',
      quantity: 1,
    }).then(
      () => ({ status: 'success' }),
      (error) => ({ status: error.code }),
    ),
  ),
);

const successes = results.filter((result) => result.status === 'success').length;
const soldOut = results.filter((result) => result.status === 'SOLD_OUT').length;
const tier = await repository.findTier('last-seat-tier');

console.log(`Successful bookings: ${successes}`);
console.log(`SOLD_OUT results: ${soldOut}`);
console.log(`Seats sold: ${tier.sold}`);
console.log(`Capacity: ${tier.capacity}`);

repository.close();
