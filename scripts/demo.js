import {
  addTier,
  bookTickets,
  cancelBooking,
  createEvent,
  createStore,
  findBookingByReference,
  joinWaitlist
} from '../src/domain/inventory.js';
import { DomainError } from '../src/domain/errors.js';

const store = createStore();
const event = createEvent(store, {
  title: 'Build 1 Launch Night',
  city: 'Lagos',
  venue: 'Civic Hall',
  date: '2026-12-05'
});
const tier = addTier(store, event.id, {
  name: 'General admission',
  capacity: 3,
  priceCents: 2500
});

const adaBooking = bookTickets(store, tier.id, 'Ada', 2);
console.log(`Ada books 2 of 3 tickets (reference ${adaBooking.reference}).`);

try {
  bookTickets(store, tier.id, 'Bayo', 2);
} catch (error) {
  if (!(error instanceof DomainError) || error.code !== 'SOLD_OUT') throw error;
  console.log(`Bayo is refused: ${error.code} (only 1 ticket remains).`);
}

bookTickets(store, tier.id, 'Chidi', 1);
console.log('Chidi books the last ticket: the event is sold out.');

const firstInLine = joinWaitlist(store, tier.id, 'Dara', 1);
joinWaitlist(store, tier.id, 'Efe', 1);
console.log(`${firstInLine.attendeeName} and Efe join the waitlist.`);

const found = findBookingByReference(store, adaBooking.reference);
console.log(`Lookup by reference found ${found.attendeeName}'s booking.`);

cancelBooking(store, adaBooking.id);
console.log(`Ada cancels and releases ${adaBooking.quantity} tickets.`);
console.log(`The next person in line is ${store.waitlists.get(tier.id).peek().attendeeName}.`);
