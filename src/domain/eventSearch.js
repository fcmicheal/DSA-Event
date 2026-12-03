import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

function invalid(message) {
  throw new DomainError('VALIDATION', message);
}

function requireSummaries(summaries) {
  if (!Array.isArray(summaries)) invalid('Event summaries must be an array.');
}

function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object.`);
  }
}

function parseIsoDate(value, label, endOfDate = false) {
  if (typeof value !== 'string') invalid(`${label} must be an ISO date string.`);

  const dateOnly = DATE_ONLY_PATTERN.exec(value);
  const dateTime = ISO_DATE_TIME_PATTERN.exec(value);
  const match = dateOnly ?? dateTime;
  if (!match) invalid(`${label} must be an ISO date string.`);

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(year, month - 1, day);

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day ||
    !Number.isFinite(Date.parse(dateTime && !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? `${value}Z` : value))
  ) {
    invalid(`${label} must be a real date.`);
  }

  if (dateOnly && endOfDate) {
    calendarDate.setUTCDate(calendarDate.getUTCDate() + 1);
    return calendarDate.getTime() - 1;
  }
  if (dateOnly) return calendarDate.getTime();
  return Date.parse(
    dateTime && !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? `${value}Z` : value
  );
}

function requireTextField(event, field, label) {
  if (typeof event[field] !== 'string') {
    invalid(`${label} must be a string.`);
  }
  return event[field];
}

function pricesFor(event) {
  if (Object.hasOwn(event, 'cheapestPriceCents')) {
    const price = event.cheapestPriceCents;
    if (price === null) return null;
    if (!Number.isSafeInteger(price) || price < 0) {
      invalid('Event prices must be non-negative whole cents.');
    }
    return price;
  }

  const tiers = event.tiers ?? [];
  if (!Array.isArray(tiers)) invalid('Event tiers must be an array.');
  if (tiers.length === 0) return null;
  let cheapest = Infinity;
  for (const tier of tiers) {
    requireRecord(tier, 'Ticket tier');
    if (!Number.isSafeInteger(tier.priceCents) || tier.priceCents < 0) {
      invalid('Event prices must be non-negative whole cents.');
    }
    cheapest = Math.min(cheapest, tier.priceCents);
  }
  return cheapest;
}

function seatsAvailableFor(event) {
  if (Object.hasOwn(event, 'seatsLeft')) {
    if (!Number.isSafeInteger(event.seatsLeft) || event.seatsLeft < 0) {
      invalid('Event seats left must be a non-negative whole number.');
    }
    return event.seatsLeft;
  }

  const tiers = event.tiers ?? [];
  if (!Array.isArray(tiers)) invalid('Event tiers must be an array.');
  return tiers.reduce((total, tier) => {
    requireRecord(tier, 'Ticket tier');
    const seatsLeft =
      tier.seatsLeft === undefined ? tier.capacity - tier.sold : tier.seatsLeft;
    if (!Number.isSafeInteger(seatsLeft) || seatsLeft < 0) {
      invalid('Ticket tier availability must be a non-negative whole number.');
    }
    return total + seatsLeft;
  }, 0);
}

function compareText(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function compareTitleAndId(left, right) {
  return (
    compareText(left.title, right.title) ||
    compareText(left.id, right.id)
  );
}

export function filterEvents(summaries, criteria = {}) {
  requireSummaries(summaries);
  requireRecord(criteria, 'Search criteria');
  const {
    q,
    city,
    from,
    to,
    maxPriceCents,
    onlyAvailable = false
  } = criteria;

  if (q !== undefined && typeof q !== 'string') invalid('Search text must be a string.');
  if (city !== undefined && typeof city !== 'string') invalid('City must be a string.');
  if (maxPriceCents !== undefined &&
      (!Number.isSafeInteger(maxPriceCents) || maxPriceCents < 0)) {
    invalid('Maximum price must be a non-negative whole number of cents.');
  }
  if (typeof onlyAvailable !== 'boolean') invalid('onlyAvailable must be a boolean.');

  const fromTime = from === undefined ? null : parseIsoDate(from, 'From date');
  const toTime = to === undefined ? null : parseIsoDate(to, 'To date', true);
  const query = q?.trim().toLowerCase();
  const requestedCity = city?.trim().toLowerCase();

  return summaries.filter((event) => {
    requireRecord(event, 'Event summary');

    if (query) {
      const title = requireTextField(event, 'title', 'Event title').toLowerCase();
      const venue = requireTextField(event, 'venue', 'Event venue').toLowerCase();
      if (!title.includes(query) && !venue.includes(query)) return false;
    }
    if (requestedCity) {
      const eventCity = requireTextField(event, 'city', 'Event city').toLowerCase();
      if (eventCity !== requestedCity) return false;
    }
    if (fromTime !== null || toTime !== null) {
      const eventTime = parseIsoDate(event.date, 'Event date');
      if (fromTime !== null && eventTime < fromTime) return false;
      if (toTime !== null && eventTime > toTime) return false;
    }
    if (maxPriceCents !== undefined) {
      const cheapestPrice = pricesFor(event);
      if (cheapestPrice === null || cheapestPrice > maxPriceCents) return false;
    }
    if (onlyAvailable && seatsAvailableFor(event) <= 0) return false;
    return true;
  });
}

export function sortEvents(summaries, sortBy) {
  requireSummaries(summaries);
  if (!['date', 'price', 'availability'].includes(sortBy)) {
    invalid(`Unknown event sort option "${sortBy}".`);
  }

  const decorated = summaries.map((event) => {
    requireRecord(event, 'Event summary');
    const title = requireTextField(event, 'title', 'Event title');
    const id = requireTextField(event, 'id', 'Event id');
    let value;

    if (sortBy === 'date') {
      value = parseIsoDate(event.date, 'Event date');
    } else if (sortBy === 'price') {
      value = pricesFor(event);
    } else {
      value = seatsAvailableFor(event);
    }
    return { event, title, id, value };
  });

  const ordered = mergeSort(decorated, (left, right) => {
    let comparison = 0;
    if (sortBy === 'date') {
      comparison = left.value - right.value;
    } else if (sortBy === 'price') {
      if (left.value === null && right.value !== null) comparison = 1;
      else if (left.value !== null && right.value === null) comparison = -1;
      else if (left.value !== null && right.value !== null) {
        comparison = left.value - right.value;
      }
    } else {
      comparison = right.value - left.value;
    }
    return comparison || compareTitleAndId(left, right);
  });

  return ordered.map(({ event }) => event);
}

export function searchEvents(summaries, criteria, sortBy) {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
