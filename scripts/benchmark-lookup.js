import { randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const BOOKINGS = 100_000;
const LOOKUPS = 500;

const bookingsArray = [];
const bookingsMap = new Map();

for (let i = 0; i < BOOKINGS; i += 1) {
  const reference = `WK-${String(i).padStart(6, '0')}`;
  const record = {
    id: i + 1,
    reference,
    makerName: `Maker ${i + 1}`,
    quantity: 1,
  };
  bookingsArray.push(record);
  bookingsMap.set(reference, record);
}

// Sample random references across the full dataset so Array.find cannot hit early every time.
const sampleReferences = Array.from({ length: LOOKUPS }, () => {
  const index = randomInt(0, BOOKINGS);
  return bookingsArray[index].reference;
});

// 1. Linear scan with Array.find — O(n) per lookup, O(k * n) total.
const arrayStart = performance.now();
let arrayChecksum = 0;
for (const ref of sampleReferences) {
  const hit = bookingsArray.find((entry) => entry.reference === ref);
  if (hit) {
    arrayChecksum += hit.id;
  }
}
const arrayMs = performance.now() - arrayStart;

// 2. Hash table lookup with Map.get — O(1) expected per lookup, O(k) total.
const mapStart = performance.now();
let mapChecksum = 0;
for (const ref of sampleReferences) {
  const hit = bookingsMap.get(ref);
  if (hit) {
    mapChecksum += hit.id;
  }
}
const mapMs = performance.now() - mapStart;

if (arrayChecksum !== mapChecksum) {
  throw new Error('Benchmark integrity check failed: checksums differ.');
}

const speedup = mapMs > 0 ? arrayMs / mapMs : Infinity;

console.log(`Dataset size : ${BOOKINGS.toLocaleString()} reservations`);
console.log(`Lookup sample: ${LOOKUPS.toLocaleString()} reference lookups\n`);
console.log(`Array.find (O(n)) : ${arrayMs.toFixed(3)} ms`);
console.log(`Map.get    (O(1)) : ${mapMs.toFixed(3)} ms`);
console.log(`Speedup           : ${speedup.toFixed(1)}x faster with Map.get`);
console.log(
  '\nWhy: Array.find scans elements one-by-one until a match is found (linear O(n) growth as BOOKINGS doubles), whereas Map.get hashes the key to jump straight to the bucket in constant O(1) time.'
);
