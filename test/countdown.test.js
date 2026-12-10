import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCountdown } from '../public/js/countdown.js';

test('formats the remaining seat-hold time as minutes and seconds', () => {
  assert.equal(formatCountdown(10 * 60 * 1000), '10:00');
  assert.equal(formatCountdown(59 * 1000), '00:59');
  assert.equal(formatCountdown(1), '00:01');
});

test('clamps elapsed seat-hold time to zero', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-1000), '00:00');
});
