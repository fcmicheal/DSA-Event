import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { createApp } from '../src/http/app.js';
import {
  mockPaymentGateway,
  SUCCESS_TOKEN
} from '../src/lib/mockPaymentGateway.js';

async function withServer(server, run) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

function request(url, { method = 'GET', userId, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (userId) headers['x-user-id'] = userId;
    if (body !== undefined) headers['content-type'] = 'application/json';

    const req = httpRequest(url, { method, headers }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          statusCode: response.statusCode,
          body: text ? JSON.parse(text) : null
        });
      });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

test('real API supports event publishing, search, bookings, payment and cancellation', async () => {
  let chargeCount = 0;
  const chargeInputs = [];
  const paymentGateway = {
    async charge(input) {
      chargeCount += 1;
      chargeInputs.push(input);
      assert.equal(Number.isSafeInteger(input.amountCents), true);
      assert.ok(input.idempotencyKey);
      return mockPaymentGateway.charge(input);
    }
  };
  const server = createApp({ paymentGateway });

  await withServer(server, async (baseUrl) => {
    const created = await request(`${baseUrl}/api/events`, {
      method: 'POST',
      body: {
        title: 'Lagos Tech Meetup',
        city: 'Lagos',
        venue: 'Civic Hall',
        date: '2026-12-05'
      }
    });
    assert.equal(created.statusCode, 200);
    assert.equal(created.body.published, false);

    const missingTierPublish = await request(
      `${baseUrl}/api/events/${created.body.id}/publish`,
      { method: 'POST' }
    );
    assert.equal(missingTierPublish.body.error.code, 'INVALID_STATE');

    const invalidEvent = await request(`${baseUrl}/api/events`, {
      method: 'POST',
      body: { title: 'Invalid', city: 'Lagos', venue: 'Hall', date: '2026-02-30' }
    });
    assert.equal(invalidEvent.body.error.code, 'VALIDATION');

    const missingEventTier = await request(`${baseUrl}/api/events/missing-event/tiers`, {
      method: 'POST',
      body: { name: 'General', priceCents: 1250, capacity: 5 }
    });
    assert.equal(missingEventTier.statusCode, 404);
    assert.equal(missingEventTier.body.error.code, 'NOT_FOUND');

    const tierResponse = await request(`${baseUrl}/api/events/${created.body.id}/tiers`, {
      method: 'POST',
      body: { name: 'General', priceCents: 1250, capacity: 5 }
    });
    assert.equal(tierResponse.body.sold, 0);
    assert.equal(tierResponse.body.seatsLeft, 5);

    const published = await request(`${baseUrl}/api/events/${created.body.id}/publish`, {
      method: 'POST'
    });
    assert.equal(published.body.published, true);

    const search = await request(
      `${baseUrl}/api/events?q=TECH&city=lagos&maxPriceCents=1250&sort=price`
    );
    assert.equal(search.statusCode, 200);
    assert.deepEqual(search.body.map((event) => event.id), [created.body.id]);
    const invalidSearch = await request(`${baseUrl}/api/events?maxPriceCents=12.5`);
    assert.equal(invalidSearch.body.error.code, 'VALIDATION');

    const missingUser = await request(`${baseUrl}/api/bookings`, {
      method: 'POST',
      body: { tierId: tierResponse.body.id, quantity: 2 }
    });
    assert.equal(missingUser.body.error.code, 'VALIDATION');

    const paymentBooking = await request(`${baseUrl}/api/bookings`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tierResponse.body.id, quantity: 2 }
    });
    assert.equal(paymentBooking.body.status, 'pending');
    assert.equal(paymentBooking.body.totalCents, 2500);
    assert.ok(paymentBooking.body.createdAt);
    assert.equal('id' in paymentBooking.body, false);
    assert.equal('userId' in paymentBooking.body, false);

    const soldOut = await request(`${baseUrl}/api/bookings`, {
      method: 'POST',
      userId: 'attendee-2',
      body: { tierId: tierResponse.body.id, quantity: 4 }
    });
    assert.equal(soldOut.statusCode, 409);
    assert.equal(soldOut.body.error.code, 'SOLD_OUT');

    const invalidQuantity = await request(`${baseUrl}/api/bookings`, {
      method: 'POST',
      userId: 'attendee-2',
      body: { tierId: tierResponse.body.id, quantity: 11 }
    });
    assert.equal(invalidQuantity.body.error.code, 'VALIDATION');

    const forbiddenPayment = await request(
      `${baseUrl}/api/bookings/${paymentBooking.body.reference}/pay`,
      { method: 'POST', userId: 'attendee-2' }
    );
    assert.equal(forbiddenPayment.statusCode, 403);
    assert.equal(forbiddenPayment.body.error.code, 'FORBIDDEN');
    assert.equal(chargeCount, 0);

    const declined = await request(
      `${baseUrl}/api/bookings/${paymentBooking.body.reference}/pay`,
      { method: 'POST', userId: 'attendee-1', body: { decline: true } }
    );
    assert.equal(declined.statusCode, 402);
    assert.equal(declined.body.error.code, 'PAYMENT_DECLINED');

    const paid = await request(
      `${baseUrl}/api/bookings/${paymentBooking.body.reference}/pay`,
      { method: 'POST', userId: 'attendee-1', body: { paymentToken: SUCCESS_TOKEN } }
    );
    assert.equal(paid.body.status, 'paid');
    assert.ok(paid.body.paidAt);
    assert.equal('chargeId' in paid.body, false);
    assert.equal(chargeCount, 2);
    assert.deepEqual(chargeInputs.map(({ amountCents }) => amountCents), [2500, 2500]);
    assert.deepEqual(
      chargeInputs.map(({ idempotencyKey }) => idempotencyKey),
      [paymentBooking.body.reference, paymentBooking.body.reference]
    );

    const duplicatePayment = await request(
      `${baseUrl}/api/bookings/${paymentBooking.body.reference}/pay`,
      { method: 'POST', userId: 'attendee-1' }
    );
    assert.equal(duplicatePayment.body.error.code, 'INVALID_TRANSITION');
    assert.equal(chargeCount, 2);

    const cancellationBooking = await request(`${baseUrl}/api/bookings`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tierResponse.body.id, quantity: 1 }
    });
    const forbiddenCancellation = await request(
      `${baseUrl}/api/bookings/${cancellationBooking.body.reference}/cancel`,
      { method: 'POST', userId: 'attendee-2' }
    );
    assert.equal(forbiddenCancellation.body.error.code, 'FORBIDDEN');

    const cancelled = await request(
      `${baseUrl}/api/bookings/${cancellationBooking.body.reference}/cancel`,
      { method: 'POST', userId: 'attendee-1' }
    );
    assert.equal(cancelled.body.status, 'cancelled');
    assert.ok(cancelled.body.cancelledAt);

    const payCancelled = await request(
      `${baseUrl}/api/bookings/${cancellationBooking.body.reference}/pay`,
      { method: 'POST', userId: 'attendee-1' }
    );
    assert.equal(payCancelled.body.error.code, 'INVALID_TRANSITION');
    assert.equal(chargeCount, 2);
  });
});
