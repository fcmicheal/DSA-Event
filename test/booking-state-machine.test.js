import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_STATES,
  assertTransition,
  canTransition
} from '../src/domain/bookingStateMachine.js';
import { DomainError } from '../src/domain/errors.js';

const allowedTransitions = [
  ['pending', 'paid'],
  ['pending', 'cancelled'],
  ['paid', 'checked_in'],
  ['paid', 'refunded'],
  ['paid', 'cancelled']
];

test('every allowed booking transition is accepted', () => {
  for (const [from, to] of allowedTransitions) {
    assert.equal(canTransition(from, to), true);
    assert.doesNotThrow(() => assertTransition(from, to));
  }
});

test('every other state pair is rejected with INVALID_TRANSITION', () => {
  for (const from of BOOKING_STATES) {
    for (const to of BOOKING_STATES) {
      if (allowedTransitions.some(([allowedFrom, allowedTo]) =>
        allowedFrom === from && allowedTo === to
      )) {
        continue;
      }

      assert.equal(canTransition(from, to), false);
      assert.throws(
        () => assertTransition(from, to),
        (error) => error instanceof DomainError && error.code === 'INVALID_TRANSITION'
      );
    }
  }
});
