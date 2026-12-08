import { bookings, events, HOLD_DURATION_MS } from './mockData.js';

const SUCCESS_TOKEN = 'tok_success';
const DECLINED_TOKEN = 'tok_declined';

function apiError(code, message) {
  const error = new Error(message);
  error.code = code;
  error.error = { code, message };
  return error;
}

function copyEvent(event, includeTiers = true) {
  const copy = { ...event };
  if (includeTiers) copy.tiers = event.tiers.map((tier) => ({ ...tier }));
  return copy;
}

function priceFor(event) {
  return Math.min(...event.tiers.map((tier) => tier.priceCents));
}

function availableFor(event) {
  return event.tiers.reduce((sum, tier) => sum + tier.seatsLeft, 0);
}

function compareText(left, right) {
  return left.localeCompare(right);
}

export async function listEvents(criteria = {}) {
  const { q = '', city = '', maxPriceCents, sort = 'date' } = criteria;
  if (maxPriceCents !== undefined &&
      (!Number.isSafeInteger(maxPriceCents) || maxPriceCents < 0)) {
    throw apiError('VALIDATION', 'Maximum price must be a non-negative whole number of cents.');
  }
  if (!['date', 'price', 'availability'].includes(sort)) {
    throw apiError('VALIDATION', 'Unknown event sort option.');
  }

  const query = String(q).trim().toLowerCase();
  const requestedCity = String(city).trim().toLowerCase();
  const filtered = events.filter((event) => {
    if (event.status !== 'published') return false;
    if (query && !`${event.title} ${event.venue}`.toLowerCase().includes(query)) return false;
    if (requestedCity && event.city.toLowerCase() !== requestedCity) return false;
    if (maxPriceCents !== undefined && priceFor(event) > maxPriceCents) return false;
    if (criteria.onlyAvailable === true && availableFor(event) === 0) return false;
    if (criteria.from && new Date(event.startsAt) < new Date(criteria.from)) return false;
    if (criteria.to) {
      const end = /^\d{4}-\d{2}-\d{2}$/.test(criteria.to)
        ? new Date(`${criteria.to}T23:59:59.999Z`)
        : new Date(criteria.to);
      if (new Date(event.startsAt) > end) return false;
    }
    return true;
  });

  filtered.sort((left, right) => {
    let order = 0;
    if (sort === 'date') order = Date.parse(left.startsAt) - Date.parse(right.startsAt);
    if (sort === 'price') order = priceFor(left) - priceFor(right);
    if (sort === 'availability') order = availableFor(right) - availableFor(left);
    return order || compareText(left.title, right.title) || compareText(left.id, right.id);
  });

  return { events: filtered.map((event) => copyEvent(event)) };
}

export async function getEvent(eventId) {
  const event = events.find((item) => item.id === eventId && item.status === 'published');
  if (!event) throw apiError('NOT_FOUND', `Event "${eventId}" was not found.`);
  return copyEvent(event);
}

function releaseBooking(booking) {
  if (booking.status !== 'pending') return;
  const event = events.find((item) => item.id === booking.eventId);
  const tier = event?.tiers.find((item) => item.id === booking.tierId);
  if (tier) {
    tier.sold -= booking.quantity;
    tier.seatsLeft += booking.quantity;
  }
  booking.status = 'expired';
  clearTimeout(booking.holdTimer);
}

export async function createBooking({ tierId, quantity } = {}) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    throw apiError('VALIDATION', 'Quantity must be a whole number between 1 and 10.');
  }
  const event = events.find((item) =>
    item.status === 'published' && item.tiers.some((tier) => tier.id === tierId)
  );
  const tier = event?.tiers.find((item) => item.id === tierId);
  if (!tier) throw apiError('NOT_FOUND', `Ticket tier "${tierId}" was not found.`);
  if (quantity > tier.seatsLeft) {
    throw apiError('SOLD_OUT', `Not enough tickets left in ${tier.name}.`);
  }

  tier.sold += quantity;
  tier.seatsLeft -= quantity;
  const reference = `GTH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const booking = {
    reference,
    eventId: event.id,
    tierId: tier.id,
    quantity,
    amountCents: tier.priceCents * quantity,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  booking.holdTimer = setTimeout(() => releaseBooking(booking), HOLD_DURATION_MS);
  bookings.set(reference, booking);
  const { holdTimer, ...visibleBooking } = booking;
  return { ...visibleBooking };
}

export async function pay(reference, { paymentToken } = {}) {
  const booking = bookings.get(reference);
  if (!booking) throw apiError('NOT_FOUND', `Booking "${reference}" was not found.`);
  if (booking.status !== 'pending') {
    throw apiError('INVALID_TRANSITION', `A ${booking.status} booking cannot be paid.`);
  }
  if (paymentToken === DECLINED_TOKEN || paymentToken !== SUCCESS_TOKEN) {
    throw apiError('PAYMENT_DECLINED', 'The card was declined. Try another card.');
  }

  clearTimeout(booking.holdTimer);
  booking.status = 'paid';
  booking.paidAt = new Date().toISOString();
  const { holdTimer, ...visibleBooking } = booking;
  return { ...visibleBooking };
}
