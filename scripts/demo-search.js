import {
  addTier,
  bookSeats,
  createStore,
  createWorkshop,
  listWorkshopSummaries,
  publishWorkshop,
} from '../src/domain/inventory.js';
import { searchWorkshops } from '../src/domain/workshopSearch.js';

function formatNaira(kobo) {
  if (kobo === null) {
    return 'N/A';
  }
  return `₦${(kobo / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function printSummaries(label, items) {
  console.log(`\n${label} (${items.length} found):`);
  for (const ws of items) {
    console.log(
      `  - ${ws.title} [${ws.category}] @ ${ws.studio}, ${ws.city} | ${ws.startsAt.slice(0, 10)} | from ${formatNaira(ws.minPriceKobo)} | ${ws.totalSeatsAvailable} seats left`
    );
  }
}

const store = createStore();

const laser = createWorkshop(store, {
  title: 'Laser Cutter Prototyping',
  instructorName: 'Tunde Adeyemi',
  city: 'Lagos',
  studio: 'Yaba Fabrication Hub',
  category: 'Digital Fabrication',
  startsAt: '2026-12-18T10:00:00Z',
});
addTier(store, laser.id, { name: 'Observer', priceKobo: 800_000, capacity: 4 });
addTier(store, laser.id, { name: 'Full Kit', priceKobo: 2_200_000, capacity: 6 });
publishWorkshop(store, laser.id);

const pottery = createWorkshop(store, {
  title: 'Pottery Wheel Basics',
  instructorName: 'Amaka Okafor',
  city: 'Lagos',
  studio: 'Lekki Clay Loft',
  category: 'Ceramics',
  startsAt: '2026-12-12T14:00:00Z',
});
const potteryTier = addTier(store, pottery.id, {
  name: 'Clay Bench',
  priceKobo: 1_250_000,
  capacity: 2,
});
publishWorkshop(store, pottery.id);
bookSeats(store, {
  workshopId: pottery.id,
  tierId: potteryTier.id,
  makerName: 'Chidi Eze',
  quantity: 2,
});

const robotics = createWorkshop(store, {
  title: 'Arduino Robotics Bench',
  instructorName: 'Ibrahim Musa',
  city: 'Abuja',
  studio: 'Wuse Hardware Lab',
  category: 'Electronics',
  startsAt: '2026-12-12T09:00:00Z',
});
addTier(store, robotics.id, { name: 'Starter Bench', priceKobo: 1_250_000, capacity: 8 });
publishWorkshop(store, robotics.id);

const joinery = createWorkshop(store, {
  title: 'Hardwood Joinery Intensive',
  instructorName: 'Seyi Balogun',
  city: 'Lagos',
  studio: 'Ikeja Timber Annex',
  category: 'Woodworking',
  startsAt: '2026-12-10T17:00:00Z',
});
addTier(store, joinery.id, { name: 'Timber Bench', priceKobo: 3_000_000, capacity: 5 });
publishWorkshop(store, joinery.id);

// Draft workshop stays hidden from public listings.
createWorkshop(store, {
  title: 'Draft Metal Welding Session',
  instructorName: 'Kolawole Dada',
  city: 'Ibadan',
  studio: 'Bodija Metal Works',
  category: 'Metalwork',
  startsAt: '2026-12-22T12:00:00Z',
});

const publishedCatalog = listWorkshopSummaries(store, { publishedOnly: true });

console.log('=== CraftLab Workshop Booking — Build 2 Search & Merge Sort Demo ===');

printSummaries(
  '1. Published workshops sorted by lowest price (sortBy="price")',
  searchWorkshops(publishedCatalog, {}, 'price')
);

printSummaries(
  '2. Available Lagos workshops up to ₦20,000.00 (city="lagos", onlyAvailable=true, maxPriceKobo=2_000_000)',
  searchWorkshops(
    publishedCatalog,
    {
      city: 'lagos',
      onlyAvailable: true,
      maxPriceKobo: 2_000_000,
    },
    'date'
  )
);

printSummaries(
  '3. Workshops up to 2026-12-12 sorted by date (includes 14:00 session on 2026-12-12)',
  searchWorkshops(publishedCatalog, { to: '2026-12-12' }, 'date')
);

printSummaries(
  '4. All published workshops sorted by availability (sortBy="availability")',
  searchWorkshops(publishedCatalog, {}, 'availability')
);
