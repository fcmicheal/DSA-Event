import assert from 'node:assert/strict';
import test from 'node:test';
import { createBooking, getEvent, listEvents, pay } from '../public/js/api.js';
import { events } from '../public/js/mockData.js';
import { formatPrice } from '../public/js/ui.js';

test('mock event search filters by text, city and maximum price, then sorts without mutation', async () => {
  const originalOrder = events.map((event) => event.id);
  const { events: results } = await listEvents({
    q: 'jAzZ',
    city: 'ABUJA',
    maxPriceCents: 200000,
    sort: 'price'
  });

  assert.deepEqual(results.map((event) => event.title), ['Abuja After Hours: Jazz Night']);
  assert.deepEqual(events.map((event) => event.id), originalOrder);
  assert.equal(formatPrice(250000), '₦2,500');
});

test('booking enforces quantity and availability, and a declined payment can be retried', async () => {
  const event = events.find((item) => item.id === 'lagos-ideas-forum');
  const tier = event.tiers.find((item) => item.id === 'ideas-general');
  const initialSeatsLeft = tier.seatsLeft;

  await assert.rejects(
    createBooking({ tierId: tier.id, quantity: 11 }),
    (error) => error.error.code === 'VALIDATION'
  );
  await assert.rejects(
    createBooking({ tierId: 'ideas-front-row', quantity: 1 }),
    (error) => error.error.code === 'SOLD_OUT'
  );

  const booking = await createBooking({ tierId: tier.id, quantity: 2 });
  assert.equal(booking.status, 'pending');
  assert.equal(booking.amountCents, tier.priceCents * 2);
  assert.equal((await getEvent(event.id)).tiers.find((item) => item.id === tier.id).seatsLeft,
    initialSeatsLeft - 2);

  await assert.rejects(
    pay(booking.reference, { paymentToken: 'tok_declined' }),
    (error) => error.error.code === 'PAYMENT_DECLINED'
  );
  assert.equal(booking.status, 'pending');
  assert.equal((await pay(booking.reference, { paymentToken: 'tok_success' })).status, 'paid');

  tier.sold -= 2;
  tier.seatsLeft += 2;
});
