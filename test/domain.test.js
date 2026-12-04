import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTier,
  bookTickets,
  cancelBooking,
  createEvent,
  createStore,
  listEventSummaries,
  joinWaitlist,
  offerNextOnWaitlist,
  publishEvent,
  seatsLeft,
  unpublishEvent
} from '../src/domain/inventory.js';
import {
  filterEvents,
  searchEvents,
  SORT_OPTIONS,
  sortEvents,
  summarizeEvent
} from '../src/domain/eventSearch.js';
import { DomainError } from '../src/domain/errors.js';
import { mergeSort } from '../src/domain/sorting.js';

function makeStore() {
  return createStore();
}

function createValidEvent(store, overrides = {}) {
  return createEvent(store, {
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Civic Hall',
    date: '2026-12-05',
    ...overrides
  });
}

function summary(overrides = {}) {
  return {
    id: 'event-1',
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Civic Hall',
    date: '2026-12-05',
    published: true,
    tiers: [{ id: 'tier-1', priceCents: 5000, capacity: 10, sold: 2 }],
    ...overrides
  };
}

function assertDomainCode(operation, code) {
  assert.throws(operation, (error) => {
    assert.ok(error instanceof DomainError);
    assert.equal(error.code, code);
    return true;
  });
}

test('S02: an event is saved with a new id as a draft and is hidden from the public list', () => {
  const store = makeStore();
  const event = createValidEvent(store);

  assert.ok(event.id);
  assert.equal(event.title, 'Lagos Tech Meetup');
  assert.equal(event.city, 'Lagos');
  assert.equal(event.venue, 'Civic Hall');
  assert.equal(event.date, '2026-12-05');
  assert.equal(event.published, false);
  assert.equal(store.events.get(event.id), event);
  assert.deepEqual(listEventSummaries(store), []);
  assert.equal(listEventSummaries(store, { publishedOnly: false })[0].id, event.id);
});

test('S02: missing required fields and impossible dates reject without saving', () => {
  const store = makeStore();
  for (const invalidEvent of [
    { city: 'Lagos', venue: 'Civic Hall', date: '2026-12-05' },
    { title: 'Meetup', venue: 'Civic Hall', date: '2026-12-05' },
    { title: 'Meetup', city: 'Lagos', venue: 'Civic Hall', date: '2026-02-30' }
  ]) {
    assertDomainCode(() => createEvent(store, invalidEvent), 'VALIDATION');
    assert.equal(store.events.size, 0);
  }
});

test('S03: a tier records whole-cent price, capacity, sold count and seats left', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, {
    name: 'General',
    priceCents: 500000,
    capacity: 100
  });
  const [eventSummary] = listEventSummaries(store, { publishedOnly: false });

  assert.equal(tier.sold, 0);
  assert.equal(eventSummary.tiers[0].seatsLeft, 100);
  assert.equal(eventSummary.cheapestPriceCents, 500000);
});

test('S03: fractional prices and capacities below one reject with VALIDATION', () => {
  const store = makeStore();
  const event = createValidEvent(store);

  assertDomainCode(
    () => addTier(store, event.id, { name: 'General', priceCents: 1.5, capacity: 3 }),
    'VALIDATION'
  );
  assertDomainCode(
    () => addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 0 }),
    'VALIDATION'
  );
  assert.equal(store.tiers.size, 0);
});

test('S03: adding a tier to a missing event rejects with NOT_FOUND', () => {
  assertDomainCode(
    () =>
      addTier(makeStore(), 'missing-event', {
        name: 'General',
        priceCents: 100,
        capacity: 3
      }),
    'NOT_FOUND'
  );
});

test('S04: publishing an event with tiers makes it visible to attendees', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 3 });

  assert.equal(publishEvent(store, event.id).published, true);
  assert.equal(listEventSummaries(store).length, 1);
});

test('S04: an event without tiers cannot be published and remains a draft', () => {
  const store = makeStore();
  const event = createValidEvent(store);

  assertDomainCode(() => publishEvent(store, event.id), 'INVALID_STATE');
  assert.equal(event.published, false);
  assert.deepEqual(listEventSummaries(store), []);
});

test('S04: unpublishing hides an event from the public list', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 3 });
  publishEvent(store, event.id);

  assert.equal(unpublishEvent(store, event.id).published, false);
  assert.deepEqual(listEventSummaries(store), []);
});

test('S05: query matches title or venue without case sensitivity', () => {
  const events = [
    summary(),
    summary({ id: 'event-2', title: 'Abuja Jazz Night', venue: 'National Theatre' }),
    summary({ id: 'event-3', title: 'Other', venue: 'Jazz Pavilion' })
  ];

  assert.deepEqual(
    filterEvents(events, { q: 'JAZZ' }).map((event) => event.id),
    ['event-2', 'event-3']
  );
});

test('S05: city matching is exact apart from letter case', () => {
  const events = [
    summary(),
    summary({ id: 'event-2', city: 'Abuja' }),
    summary({ id: 'event-3', city: 'Lagos Island' })
  ];

  assert.deepEqual(
    filterEvents(events, { city: 'lagos' }).map((event) => event.id),
    ['event-1']
  );
});

test('S05: maximum price uses the cheapest tier, excludes tierless events and sorts cheapest first', () => {
  const events = [
    summary({ id: 'expensive', tiers: [{ priceCents: 7000, capacity: 3, sold: 0 }] }),
    summary({
      id: 'cheap',
      title: 'Cheap',
      tiers: [
        { priceCents: 4000, capacity: 4, sold: 0 },
        { priceCents: 2000, capacity: 4, sold: 0 }
      ]
    }),
    summary({ id: 'no-tiers', tiers: [] })
  ];

  assert.deepEqual(
    searchEvents(events, { maxPriceCents: 5000 }, 'price').map((event) => event.id),
    ['cheap']
  );
});

test('S05: date sorting uses title order for same-day events and id as a further tie-breaker', () => {
  const events = [
    summary({ id: 'b', title: 'Beta', date: '2026-12-05' }),
    summary({ id: 'z', title: 'Alpha', date: '2026-12-05' }),
    summary({ id: 'a', title: 'Alpha', date: '2026-12-05' }),
    summary({ id: 'early', title: 'Zulu', date: '2026-12-04' })
  ];

  assert.deepEqual(
    sortEvents(events, 'date').map((event) => event.id),
    ['early', 'a', 'z', 'b']
  );
});

test('S05: price sorting puts events without tiers last', () => {
  const events = [
    summary({ id: 'no-price', title: 'No price', tiers: [] }),
    summary({ id: 'expensive', title: 'Expensive', tiers: [{ priceCents: 9000 }] }),
    summary({ id: 'cheap', title: 'Cheap', tiers: [{ priceCents: 1000 }] })
  ];

  assert.deepEqual(
    sortEvents(events, 'price').map((event) => event.id),
    ['cheap', 'expensive', 'no-price']
  );
});

test('S05: availability sorting puts the most seats left first and breaks ties by title then id', () => {
  const events = [
    summary({ id: 'less', title: 'Zulu', seatsLeft: 2 }),
    summary({ id: 'more', title: 'Beta', seatsLeft: 5 }),
    summary({ id: 'z', title: 'Alpha', seatsLeft: 2 }),
    summary({ id: 'a', title: 'Alpha', seatsLeft: 2 })
  ];

  assert.deepEqual(
    sortEvents(events, 'availability').map((event) => event.id),
    ['more', 'a', 'z', 'less']
  );
});

test('S05: a date-only upper bound includes events throughout that day', () => {
  const events = [
    summary({ date: '2026-12-05T17:00:00Z' }),
    summary({ id: 'next-day', date: '2026-12-06T00:00:00Z' })
  ];

  assert.deepEqual(
    filterEvents(events, { to: '2026-12-05' }).map((event) => event.id),
    ['event-1']
  );
});

test('S05: date ranges are inclusive and availability filtering keeps events with seats', () => {
  const events = [
    summary({ id: 'from', date: '2026-12-05', seatsLeft: 1 }),
    summary({ id: 'full', date: '2026-12-06', seatsLeft: 0 }),
    summary({ id: 'after', date: '2026-12-07', seatsLeft: 3 })
  ];

  assert.deepEqual(
    filterEvents(events, {
      from: '2026-12-05',
      to: '2026-12-06',
      onlyAvailable: true
    }).map((event) => event.id),
    ['from']
  );
});

test('S05: bad dates, fractional prices and unknown sort options reject with VALIDATION', () => {
  assertDomainCode(() => filterEvents([summary()], { from: '2026-02-30' }), 'VALIDATION');
  assertDomainCode(() => filterEvents([summary()], { maxPriceCents: 1.25 }), 'VALIDATION');
  assertDomainCode(() => sortEvents([summary()], 'random'), 'VALIDATION');
  assertDomainCode(
    () => sortEvents([summary({ date: 'not-a-date' })], 'date'),
    'VALIDATION'
  );
});

test('S05: filtering and sorting return new lists and never change their input', () => {
  const events = [
    summary({ id: 'late', date: '2026-12-06' }),
    summary({ id: 'early', date: '2026-12-05' })
  ];
  const original = structuredClone(events);

  const filtered = filterEvents(events, { city: 'lagos' });
  const sorted = sortEvents(events, 'date');
  const searched = searchEvents(events, {}, 'date');

  assert.notEqual(filtered, events);
  assert.notEqual(sorted, events);
  assert.notEqual(searched, events);
  assert.deepEqual(events, original);
});

test('S05: empty event lists remain empty for filtering, sorting and searching', () => {
  assert.deepEqual(filterEvents([], { q: 'anything' }), []);
  assert.deepEqual(sortEvents([], 'price'), []);
  assert.deepEqual(searchEvents([], {}, 'availability'), []);
});

test('mergeSort is stable, returns a new array and leaves its input untouched', () => {
  const items = [
    { key: 1, label: 'first' },
    { key: 0, label: 'middle' },
    { key: 1, label: 'second' }
  ];
  const sorted = mergeSort(items, (left, right) => left.key - right.key);

  assert.notEqual(sorted, items);
  assert.deepEqual(sorted.map(({ label }) => label), ['middle', 'first', 'second']);
  assert.deepEqual(items.map(({ label }) => label), ['first', 'middle', 'second']);
});

test('S06: booking creates a pending whole-cent booking and releases one remaining seat', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, {
    name: 'General',
    priceCents: 500000,
    capacity: 3
  });
  publishEvent(store, event.id);

  const booking = bookTickets(store, tier.id, 'Attendee', 2);

  assert.equal(booking.status, 'pending');
  assert.equal(booking.quantity, 2);
  assert.equal(booking.totalCents, 1000000);
  assert.equal(tier.capacity - tier.sold, 1);
});

test('S06: a sold-out booking rejects with SOLD_OUT and changes no inventory or bookings', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 1 });
  bookTickets(store, tier.id, 'First', 1);
  const before = {
    sold: tier.sold,
    bookings: [...store.bookings],
    references: [...store.bookingsByReference]
  };

  assertDomainCode(() => bookTickets(store, tier.id, 'Second', 1), 'SOLD_OUT');
  assert.equal(tier.sold, before.sold);
  assert.deepEqual([...store.bookings], before.bookings);
  assert.deepEqual([...store.bookingsByReference], before.references);
});

test('S06: quantities outside 1 through 10 reject with VALIDATION and do not change inventory', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 20 });

  for (const quantity of [0, -1, 1.5, 11]) {
    assertDomainCode(
      () => bookTickets(store, tier.id, 'Attendee', quantity),
      'VALIDATION'
    );
    assert.equal(tier.sold, 0);
    assert.equal(store.bookings.size, 0);
  }
});

test('cancelling twice reports CONFLICT and does not release seats a second time', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, { name: 'General', priceCents: 100, capacity: 2 });
  const booking = bookTickets(store, tier.id, 'Attendee', 1);

  cancelBooking(store, booking.id);
  assert.equal(tier.sold, 0);
  assertDomainCode(() => cancelBooking(store, booking.id), 'CONFLICT');
  assert.equal(tier.sold, 0);
});

test('summarizeEvent prepares a complete public event summary without changing its inputs', () => {
  const event = {
    id: 'event-1',
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Civic Hall',
    date: '2026-12-05',
    published: true
  };
  const tiers = [
    { id: 'tier-1', name: 'General', priceCents: 500, capacity: 10, sold: 3 }
  ];
  const summary = summarizeEvent(event, tiers);

  assert.equal(summary.cheapestPriceCents, 500);
  assert.equal(summary.seatsLeft, 7);
  assert.equal(summary.tiers[0].seatsLeft, 7);
  assert.equal(summary.tierCount, 1);
  assert.equal(summary.minPriceCents, 500);
  assert.equal(summary.startsAt, '2026-12-05');
  assert.equal(summary.status, 'published');
  assert.equal(seatsLeft(tiers[0]), 7);
  assert.deepEqual(tiers, [
    { id: 'tier-1', name: 'General', priceCents: 500, capacity: 10, sold: 3 }
  ]);
});

test('search helpers support startsAt and minPriceCents summaries with default date sorting', () => {
  const events = [
    {
      id: 'later',
      title: 'alpha',
      city: 'Lagos',
      venue: 'Hall',
      startsAt: '2026-12-06T09:00:00Z',
      minPriceCents: 500,
      seatsLeft: 2
    },
    {
      id: 'earlier',
      title: 'Alpha',
      city: 'Lagos',
      venue: 'Hall',
      startsAt: '2026-12-05T09:00:00Z',
      minPriceCents: 300,
      seatsLeft: 2
    }
  ];

  assert.deepEqual(SORT_OPTIONS, ['date', 'price', 'availability']);
  assert.deepEqual(
    searchEvents(events, { from: '2026-12-05', maxPriceCents: 400 })
      .map((event) => event.id),
    ['earlier']
  );
  assert.deepEqual(sortEvents(events).map((event) => event.id), ['earlier', 'later']);
});

test('waitlist entries are offered only when the head quantity fits the remaining seats', () => {
  const store = makeStore();
  const event = createValidEvent(store);
  const tier = addTier(store, event.id, {
    name: 'General',
    priceCents: 100,
    capacity: 2
  });
  bookTickets(store, tier.id, 'First', 2);

  const entry = joinWaitlist(store, tier.id, 'Waiting attendee', 1);
  assert.equal(offerNextOnWaitlist(store, tier.id), undefined);

  cancelBooking(store, [...store.bookings.values()][0].id);
  assert.equal(offerNextOnWaitlist(store, tier.id).id, entry.id);
});
