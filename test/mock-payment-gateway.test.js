import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMockPaymentGateway,
  DECLINED_TOKEN,
  SUCCESS_TOKEN
} from '../src/lib/mockPaymentGateway.js';

test('successful charges are idempotent by key', async () => {
  const gateway = createMockPaymentGateway();
  const input = {
    amountCents: 2500,
    paymentToken: SUCCESS_TOKEN,
    idempotencyKey: 'booking-1'
  };

  const first = await gateway.charge(input);
  const repeated = await gateway.charge({ ...input, amountCents: 3000 });

  assert.deepEqual(repeated, first);
  assert.equal(first.status, 'succeeded');
  assert.equal(first.amountCents, 2500);
  assert.equal(gateway.chargeCount, 1);
});

test('declined attempts are not remembered and unknown tokens decline', async () => {
  const gateway = createMockPaymentGateway();
  const input = { amountCents: 1000, idempotencyKey: 'booking-2' };

  assert.equal((await gateway.charge({ ...input, paymentToken: DECLINED_TOKEN })).status, 'declined');
  assert.equal((await gateway.charge({ ...input, paymentToken: 'invalid' })).status, 'declined');
  assert.equal(
    (await gateway.charge({ ...input, paymentToken: SUCCESS_TOKEN })).status,
    'succeeded'
  );
  assert.equal(gateway.chargeCount, 1);
});
