import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

const MAX_TICKETS_PER_BOOKING = 10;

function invalid(message) {
  throw new DomainError('VALIDATION', message);
}

function requireStore(store) {
  if (
    !store ||
    typeof store !== 'object' ||
    !(store.events instanceof Map) ||
    !(store.tiers instanceof Map) ||
    !(store.bookings instanceof Map) ||
    !(store.bookingsByReference instanceof Map) ||
    !(store.waitlists instanceof Map)
  ) {
    invalid('A valid inventory store is required.');
  }
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object.`);
  }
}

function requirePositiveSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    invalid(`${label} must be a positive whole number.`);
  }
}

function requireQuantity(quantity) {
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_TICKETS_PER_BOOKING
  ) {
    invalid(`Ticket quantity must be a whole number from 1 to ${MAX_TICKETS_PER_BOOKING}.`);
  }
}

function requireTier(store, tierId) {
  const id = requireText(tierId, 'Tier id');
  const tier = store.tiers.get(id);
  if (!tier) {
    throw new DomainError('NOT_FOUND', `Ticket tier "${id}" was not found.`);
  }
  return tier;
}

export function createStore() {
  return {
    events: new Map(),
    tiers: new Map(),
    bookings: new Map(),
    bookingsByReference: new Map(),
    waitlists: new Map()
  };
}

export function createEvent(store, details) {
  requireStore(store);
  requireRecord(details, 'Event details');
  const name = requireText(details.name, 'Event name');

  const event = { id: newId(), name, tierIds: [] };
  store.events.set(event.id, event);
  return event;
}

export function addTier(store, eventId, details) {
  requireStore(store);
  const id = requireText(eventId, 'Event id');
  const event = store.events.get(id);
  if (!event) {
    throw new DomainError('NOT_FOUND', `Event "${id}" was not found.`);
  }

  requireRecord(details, 'Ticket tier details');
  const name = requireText(details.name, 'Ticket tier name');
  requirePositiveSafeInteger(details.capacity, 'Capacity');
  if (!Number.isSafeInteger(details.priceCents) || details.priceCents < 0) {
    invalid('Price in cents must be a non-negative whole number.');
  }

  const tier = {
    id: newId(),
    eventId: event.id,
    name,
    capacity: details.capacity,
    sold: 0,
    priceCents: details.priceCents
  };
  store.tiers.set(tier.id, tier);
  event.tierIds.push(tier.id);
  return tier;
}

export function bookTickets(store, tierId, attendeeName, quantity) {
  requireStore(store);
  const tier = requireTier(store, tierId);
  const attendee = requireText(attendeeName, 'Attendee name');
  requireQuantity(quantity);

  if (tier.capacity - tier.sold < quantity) {
    throw new DomainError('SOLD_OUT', 'There are not enough tickets remaining.');
  }

  const totalCents = tier.priceCents * quantity;
  if (!Number.isSafeInteger(totalCents)) {
    invalid('Booking total exceeds the supported whole-cent range.');
  }

  let id;
  let reference;
  do {
    id = newId();
  } while (store.bookings.has(id));
  do {
    reference = newReference();
  } while (store.bookingsByReference.has(reference));

  const booking = {
    id,
    reference,
    eventId: tier.eventId,
    tierId: tier.id,
    attendeeName: attendee,
    quantity,
    totalCents,
    status: 'confirmed'
  };

  tier.sold += quantity;
  store.bookings.set(booking.id, booking);
  store.bookingsByReference.set(booking.reference, booking);
  return booking;
}

export function cancelBooking(store, bookingId) {
  requireStore(store);
  const id = requireText(bookingId, 'Booking id');
  const booking = store.bookings.get(id);
  if (!booking) {
    throw new DomainError('NOT_FOUND', `Booking "${id}" was not found.`);
  }
  if (booking.status !== 'confirmed') {
    throw new DomainError('CONFLICT', 'This booking has already been cancelled.');
  }

  const tier = store.tiers.get(booking.tierId);
  if (!tier || tier.sold < booking.quantity) {
    throw new DomainError('CONFLICT', 'Inventory is inconsistent; cancellation was not applied.');
  }

  tier.sold -= booking.quantity;
  booking.status = 'cancelled';
  return booking;
}

export function findBookingByReference(store, reference) {
  requireStore(store);
  const code = requireText(reference, 'Booking reference');
  return store.bookingsByReference.get(code) ?? null;
}

export function joinWaitlist(store, tierId, attendeeName, quantity = 1) {
  requireStore(store);
  const tier = requireTier(store, tierId);
  const attendee = requireText(attendeeName, 'Attendee name');
  requireQuantity(quantity);

  let queue = store.waitlists.get(tier.id);
  if (!queue) {
    queue = new Queue();
    store.waitlists.set(tier.id, queue);
  }

  const entry = {
    id: newId(),
    tierId: tier.id,
    attendeeName: attendee,
    quantity
  };
  queue.enqueue(entry);
  return entry;
}
