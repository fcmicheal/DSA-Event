import { DomainError } from './errors.js';

export const MAX_TICKETS_PER_BOOKING = 10;

export function invalid(message) {
  throw new DomainError('VALIDATION', message);
}

export function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

export function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object.`);
  }
}

export function requirePositiveSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    invalid(`${label} must be a positive whole number.`);
  }
}

export function requireNonNegativeSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    invalid(`${label} must be a non-negative whole number.`);
  }
}

export function requireQuantity(quantity) {
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_TICKETS_PER_BOOKING
  ) {
    invalid(`Ticket quantity must be a whole number from 1 to ${MAX_TICKETS_PER_BOOKING}.`);
  }
}

export function requireIsoDate(value, label) {
  if (typeof value !== 'string') {
    invalid(`${label} must be an ISO date string.`);
  }

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const dateTime =
    /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.exec(
      value
    );
  const match = dateOnly ?? dateTime;
  if (!match) invalid(`${label} must be an ISO date string.`);

  const [, year, month, day] = match;
  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  if (
    calendarDate.getUTCFullYear() !== Number(year) ||
    calendarDate.getUTCMonth() !== Number(month) - 1 ||
    calendarDate.getUTCDate() !== Number(day) ||
    !Number.isFinite(Date.parse(
      dateTime && !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? `${value}Z` : value
    ))
  ) {
    invalid(`${label} must be a real date.`);
  }

  return value;
}
