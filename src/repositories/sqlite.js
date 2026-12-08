import { openDatabase } from '../db/connection.js';

function toEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    date: row.starts_at,
    ownerId: row.owner_id,
    published: row.published === 1
  };
}

function toTier(row) {
  if (!row) return null;
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold
  };
}

function toBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    eventId: row.event_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    totalCents: row.total_cents,
    status: row.status,
    createdAt: row.created_at,
    paidAt: row.paid_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    chargeId: row.charge_id ?? undefined
  };
}

function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role
  };
}

export function createSqliteRepository({ databasePath, database } = {}) {
  const db = database ?? openDatabase(databasePath);

  return {
    async createUser(user) {
      db.prepare(
        'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)'
      ).run(user.id, user.name, user.email, user.passwordHash, user.role);
      return user;
    },
    async getUserByEmail(email) {
      return toUser(db.prepare(
        'SELECT id, name, email, password_hash, role FROM users WHERE email = ?'
      ).get(email));
    },
    async getUserById(id) {
      return toUser(db.prepare(
        'SELECT id, name, email, password_hash, role FROM users WHERE id = ?'
      ).get(id));
    },
    async createEvent(event) {
      db.prepare(
        'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)'
      ).run(event.ownerId, event.ownerId, `${event.ownerId}@example.test`);
      db.prepare(
        'INSERT INTO events (id, title, city, venue, starts_at, owner_id, published) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        event.id,
        event.title,
        event.city,
        event.venue,
        event.startsAt ?? event.date,
        event.ownerId,
        event.published ? 1 : 0
      );
      return event;
    },
    async getEvent(id) {
      const row = db.prepare(
        'SELECT id, title, city, venue, starts_at, owner_id, published FROM events WHERE id = ?'
      ).get(id);
      return toEvent(row);
    },
    async updateEvent(event) {
      db.prepare(
        'UPDATE events SET title = ?, city = ?, venue = ?, starts_at = ?, owner_id = ?, published = ? WHERE id = ?'
      ).run(
        event.title,
        event.city,
        event.venue,
        event.startsAt ?? event.date,
        event.ownerId,
        event.published ? 1 : 0,
        event.id
      );
      return event;
    },
    async listEvents() {
      const rows = db.prepare(
        'SELECT id, title, city, venue, starts_at, owner_id, published FROM events'
      ).all();
      return rows.map(toEvent);
    },
    async createTier(tier) {
      db.prepare(
        'INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
      return tier;
    },
    async getTier(id) {
      const row = db.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE id = ?'
      ).get(id);
      return toTier(row);
    },
    async reserveTierSeats(id, quantity) {
      const result = db.prepare(
        'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'
      ).run(quantity, id, quantity);
      return result.changes === 1;
    },
    async updateTier(tier) {
      db.prepare(
        'UPDATE ticket_tiers SET name = ?, price_cents = ?, capacity = ?, sold = ? WHERE id = ?'
      ).run(tier.name, tier.priceCents, tier.capacity, tier.sold, tier.id);
      return tier;
    },
    async listTiersForEvent(eventId) {
      const rows = db.prepare(
        'SELECT id, event_id, name, price_cents, capacity, sold FROM ticket_tiers WHERE event_id = ?'
      ).all(eventId);
      return rows.map(toTier);
    },
    async createBooking(booking) {
      db.prepare(
        'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)'
      ).run(booking.userId, booking.userId, `${booking.userId}@example.test`);
      db.prepare(
        'INSERT INTO bookings (id, reference, user_id, event_id, tier_id, quantity, total_cents, status, created_at, paid_at, cancelled_at, charge_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        booking.id,
        booking.reference,
        booking.userId,
        booking.eventId,
        booking.tierId,
        booking.quantity,
        booking.totalCents,
        booking.status,
        booking.createdAt,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.chargeId ?? null
      );
      return booking;
    },
    async getBookingByReference(reference) {
      const row = db.prepare(
        'SELECT id, reference, user_id, event_id, tier_id, quantity, total_cents, status, created_at, paid_at, cancelled_at, charge_id FROM bookings WHERE reference = ?'
      ).get(reference);
      return toBooking(row);
    },
    async listBookingsByUserId(userId) {
      const rows = db.prepare(
        'SELECT id, reference, user_id, event_id, tier_id, quantity, total_cents, status, created_at, paid_at, cancelled_at, charge_id FROM bookings WHERE user_id = ? ORDER BY created_at DESC'
      ).all(userId);
      return rows.map(toBooking);
    },
    async updateBooking(booking) {
      db.prepare(
        'UPDATE bookings SET user_id = ?, event_id = ?, tier_id = ?, quantity = ?, total_cents = ?, status = ?, created_at = ?, paid_at = ?, cancelled_at = ?, charge_id = ? WHERE id = ?'
      ).run(
        booking.userId,
        booking.eventId,
        booking.tierId,
        booking.quantity,
        booking.totalCents,
        booking.status,
        booking.createdAt,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.chargeId ?? null,
        booking.id
      );
      return booking;
    },
    close() {
      db.close();
    },
    get database() {
      return db;
    }
  };
}
