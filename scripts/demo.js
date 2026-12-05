import { DomainError } from '../src/domain/errors.js';
import {
  addTier,
  bookSeats,
  cancelReservation,
  createStore,
  createWorkshop,
  findReservationByReference,
  joinWaitlist,
  publishWorkshop,
} from '../src/domain/inventory.js';

function formatNaira(kobo) {
  return `₦${(kobo / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const store = createStore();

console.log('=== CraftLab Workshop Booking — Build 1 Demo (Naira) ===\n');

const workshop = createWorkshop(store, {
  title: 'Laser Cutter Certification & Prototyping',
  instructorName: 'Tunde Adeyemi',
  city: 'Lagos',
  studio: 'Yaba Makerspace',
  category: 'Digital Fabrication',
  startsAt: '2026-12-15T18:00:00Z',
});

const benchTier = addTier(store, workshop.id, {
  name: 'Bench Pass (Materials Included)',
  priceKobo: 1_500_000, // ₦15,000.00
  capacity: 3,
});

publishWorkshop(store, workshop.id);

console.log(
  `Created workshop "${workshop.title}" with "${benchTier.name}" (${benchTier.capacity} seats at ${formatNaira(benchTier.priceKobo)} each).`
);

// 1. Maya books 2 of 3 seats.
const mayaBooking = bookSeats(store, {
  workshopId: workshop.id,
  tierId: benchTier.id,
  makerName: 'Maya Lin',
  quantity: 2,
});
console.log(
  `\n1. Maya Lin booked ${mayaBooking.quantity} seats (ref: ${mayaBooking.reference}, total: ${formatNaira(mayaBooking.totalKobo)}). Seats left: ${benchTier.seatsAvailable}`
);

// 2. Kwame tries to book 2 seats when only 1 remains -> refused with SOLD_OUT.
try {
  bookSeats(store, {
    workshopId: workshop.id,
    tierId: benchTier.id,
    makerName: 'Kwame Boateng',
    quantity: 2,
  });
} catch (error) {
  if (error instanceof DomainError) {
    console.log(
      `\n2. Kwame Boateng refused [${error.code}]: ${error.message} Seats left unchanged: ${benchTier.seatsAvailable}`
    );
  } else {
    throw error;
  }
}

// 3. Elena books the last seat -> workshop tier sells out.
const elenaBooking = bookSeats(store, {
  workshopId: workshop.id,
  tierId: benchTier.id,
  makerName: 'Elena Alvarez',
  quantity: 1,
});
console.log(
  `\n3. Elena Alvarez booked ${elenaBooking.quantity} seat (ref: ${elenaBooking.reference}). Seats left: ${benchTier.seatsAvailable} (SOLD OUT!)`
);

// 4. Two people join the FIFO waitlist.
const waitlistFirst = joinWaitlist(store, {
  workshopId: workshop.id,
  tierId: benchTier.id,
  makerName: 'Kwame Boateng',
  seatsRequested: 2,
});
const waitlistSecond = joinWaitlist(store, {
  workshopId: workshop.id,
  tierId: benchTier.id,
  makerName: 'Noah Patel',
  seatsRequested: 1,
});
console.log(
  `\n4. Waitlist joined: #${waitlistFirst.position} ${waitlistFirst.entry.makerName}, #${waitlistSecond.position} ${waitlistSecond.entry.makerName}`
);

// 5. Fast O(1) lookup by reference code.
const found = findReservationByReference(store, mayaBooking.reference);
console.log(
  `\n5. Lookup by reference ${mayaBooking.reference}: ${found.makerName} (${found.quantity} seats, status=${found.status})`
);

// 6. Maya cancels -> seats released, double-cancel fails, next waitlist maker named.
const cancellation = cancelReservation(store, mayaBooking.reference);
console.log(
  `\n6. ${cancellation.reservation.makerName} cancelled ${cancellation.reservation.reference}. Seats now available: ${cancellation.seatsAvailable}`
);
console.log(
  `   Next person in line on waitlist: ${cancellation.nextInWaitlist.makerName} (wants ${cancellation.nextInWaitlist.seatsRequested} seats)`
);

try {
  cancelReservation(store, mayaBooking.reference);
} catch (error) {
  if (error instanceof DomainError) {
    console.log(`   Double-cancel blocked [${error.code}]: ${error.message}`);
  } else {
    throw error;
  }
}

console.log('\n=== Demo complete ===');
