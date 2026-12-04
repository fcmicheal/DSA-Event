import { randomBytes, randomUUID } from 'node:crypto';

const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const REFERENCE_LENGTH = 8;
const ACCEPTED_BYTE_LIMIT =
  Math.floor(256 / REFERENCE_ALPHABET.length) * REFERENCE_ALPHABET.length;

export function newId() {
  return randomUUID();
}

export function newReference() {
  let reference = '';

  while (reference.length < REFERENCE_LENGTH) {
    for (const byte of randomBytes(REFERENCE_LENGTH)) {
      if (byte < ACCEPTED_BYTE_LIMIT) {
        reference += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
        if (reference.length === REFERENCE_LENGTH) break;
      }
    }
  }

  return `${reference.slice(0, 4)}-${reference.slice(4)}`;
}

export const referenceCode = newReference;
