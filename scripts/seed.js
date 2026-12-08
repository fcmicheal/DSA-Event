import { openDatabase } from '../src/db/connection.js';

const db = openDatabase();

try {
  db.prepare(
    'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)'
  ).run('seed-organizer', 'Seed Organizer', 'seed-organizer@example.test');

  const events = [
    {
      id: 'seed-event-lagos',
      title: 'Lagos Tech Meetup',
      city: 'Lagos',
      venue: 'Civic Hall',
      starts_at: '2026-12-12T17:00:00Z',
      published: 1
    },
    {
      id: 'seed-event-abuja',
      title: 'Abuja Product Conference',
      city: 'Abuja',
      venue: 'National Arts Theatre',
      starts_at: '2026-12-18T09:00:00Z',
      published: 1
    },
    {
      id: 'seed-event-ibadan',
      title: 'Ibadan Community Expo',
      city: 'Ibadan',
      venue: 'International Conference Centre',
      starts_at: '2027-01-09T12:00:00Z',
      published: 1
    }
  ];

  for (const event of events) {
    db.prepare(
      'INSERT OR IGNORE INTO events (id, title, city, venue, starts_at, owner_id, published) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      event.id,
      event.title,
      event.city,
      event.venue,
      event.starts_at,
      'seed-organizer',
      event.published
    );
  }

  const tiers = [
    ['seed-tier-lagos-general', 'seed-event-lagos', 'General', 3500, 100, 0],
    ['seed-tier-lagos-vip', 'seed-event-lagos', 'VIP', 9000, 20, 0],
    ['seed-tier-abuja-general', 'seed-event-abuja', 'General', 5000, 150, 0],
    ['seed-tier-ibadan-general', 'seed-event-ibadan', 'General', 2500, 80, 0]
  ];

  for (const tier of tiers) {
    db.prepare(
      'INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(...tier);
  }

  console.log('Seed data is ready.');
} finally {
  db.close();
}
