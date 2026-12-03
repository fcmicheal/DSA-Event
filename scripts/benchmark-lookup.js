import { performance } from 'node:perf_hooks';

const BOOKINGS = 100_000;
const LOOKUPS = 500;
const bookings = Array.from({ length: BOOKINGS }, (_, index) => ({
  reference: `BOOK-${index}`,
  attendeeName: `Attendee ${index}`
}));
const bookingsByReference = new Map(
  bookings.map((booking) => [booking.reference, booking])
);
const targetReference = bookings[bookings.length - 1].reference;

function timeLookups(lookup) {
  const start = performance.now();
  let found = 0;
  for (let index = 0; index < LOOKUPS; index += 1) {
    if (lookup(targetReference)) found += 1;
  }
  return { milliseconds: performance.now() - start, found };
}

const arrayResult = timeLookups((reference) =>
  bookings.find((booking) => booking.reference === reference)
);
const mapResult = timeLookups((reference) => bookingsByReference.get(reference));

console.log(`Bookings: ${BOOKINGS.toLocaleString()} | lookups: ${LOOKUPS}`);
console.log(
  `Array.find: ${arrayResult.milliseconds.toFixed(2)} ms (${arrayResult.found} found)`
);
console.log(
  `Map.get:    ${mapResult.milliseconds.toFixed(2)} ms (${mapResult.found} found)`
);
