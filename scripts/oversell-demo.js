import { openDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';

const db = openDatabase();

try {
  db.prepare(
    'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)'
  ).run('oversell-organizer', 'Oversell Organizer', 'oversell-organizer@example.test');

  const repository = createSqliteRepository({ database: db });
  const eventService = createEventService(repository);
  const bookingService = createBookingService(repository);

  const event = await eventService.createEvent({
    title: 'Last Seat Demo',
    city: 'Lagos',
    venue: 'Demo Hall',
    startsAt: '2027-02-14T18:00:00Z'
  }, 'oversell-organizer');

  const tier = await eventService.addTier(event.id, {
    name: 'General',
    priceCents: 1000,
    capacity: 1
  }, 'oversell-organizer');

  await eventService.publishEvent(event.id, 'oversell-organizer');

  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)'
  );
  const participantIds = Array.from({ length: 50 }, (_, index) => `oversell-attendee-${index + 1}`);
  for (const participantId of participantIds) {
    insertUser.run(participantId, `Attendee ${participantId}`, `${participantId}@example.test`);
  }

  const results = await Promise.all(
    participantIds.map((participantId) =>
      bookingService.bookTickets(participantId, tier.id, 1)
        .then(() => ({ succeeded: true }))
        .catch((error) => {
          if (error.code !== 'SOLD_OUT') throw error;
          return { succeeded: false };
        })
    )
  );

  const soldTier = await repository.getTier(tier.id);
  const succeeded = results.filter((result) => result.succeeded).length;
  const failed = results.length - succeeded;

  console.log(`Successful bookings: ${succeeded}`);
  console.log(`Sold-out failures: ${failed}`);
  console.log(`Seats sold: ${soldTier.sold}`);
} finally {
  db.close();
}
