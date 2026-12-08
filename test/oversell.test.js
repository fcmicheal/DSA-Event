import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';

test('50 simultaneous SQLite bookings for one seat produce one success and 49 SOLD_OUT errors', async () => {
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'event-oversell-'));
  const repository = createSqliteRepository({
    databasePath: path.join(temporaryDirectory, 'ticketing.db')
  });

  try {
    const eventService = createEventService(repository);
    const bookingService = createBookingService(repository);
    const event = await eventService.createEvent({
      title: 'Oversell test',
      city: 'Lagos',
      venue: 'Test Hall',
      startsAt: '2027-01-01T10:00:00Z'
    }, 'organizer');
    const tier = await eventService.addTier(event.id, {
      name: 'General',
      priceCents: 1000,
      capacity: 1
    }, 'organizer');
    await eventService.publishEvent(event.id, 'organizer');

    const results = await Promise.allSettled(
      Array.from({ length: 50 }, (_, index) =>
        bookingService.bookTickets(`attendee-${index}`, tier.id, 1)
      )
    );
    const succeeded = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    const soldTier = await repository.getTier(tier.id);

    assert.equal(succeeded.length, 1);
    assert.equal(rejected.length, 49);
    assert.ok(rejected.every((result) => result.reason.code === 'SOLD_OUT'));
    assert.equal(soldTier.sold, 1);
    assert.ok(soldTier.sold <= soldTier.capacity);
  } finally {
    repository.close();
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});
