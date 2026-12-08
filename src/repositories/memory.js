import { DomainError } from '../domain/errors.js';

export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const bookingsByReference = new Map();
  const users = new Map();
  const usersByEmail = new Map();

  return {
    async createUser(user) {
      if (usersByEmail.has(user.email)) {
        throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists.');
      }
      users.set(user.id, user);
      usersByEmail.set(user.email, user);
      return user;
    },
    async getUserByEmail(email) {
      return usersByEmail.get(email) ?? null;
    },
    async getUserById(id) {
      return users.get(id) ?? null;
    },
    async createEvent(event) {
      events.set(event.id, event);
      return event;
    },
    async getEvent(id) {
      return events.get(id) ?? null;
    },
    async updateEvent(event) {
      events.set(event.id, event);
      return event;
    },
    async listEvents() {
      return [...events.values()];
    },
    async createTier(tier) {
      tiers.set(tier.id, tier);
      return tier;
    },
    async getTier(id) {
      return tiers.get(id) ?? null;
    },
    async reserveTierSeats(id, quantity) {
      const tier = tiers.get(id);
      if (!tier || tier.sold + quantity > tier.capacity) return false;
      tier.sold += quantity;
      return true;
    },
    async updateTier(tier) {
      tiers.set(tier.id, tier);
      return tier;
    },
    async listTiersForEvent(eventId) {
      return [...tiers.values()].filter((tier) => tier.eventId === eventId);
    },
    async createBooking(booking) {
      bookings.set(booking.id, booking);
      bookingsByReference.set(booking.reference, booking);
      return booking;
    },
    async getBookingByReference(reference) {
      return bookingsByReference.get(reference) ?? null;
    },
    async listBookingsByUserId(userId) {
      return [...bookings.values()].filter((booking) => booking.userId === userId);
    },
    async updateBooking(booking) {
      bookings.set(booking.id, booking);
      bookingsByReference.set(booking.reference, booking);
      return booking;
    }
  };
}
