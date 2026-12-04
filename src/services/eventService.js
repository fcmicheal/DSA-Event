import { DomainError } from '../domain/errors.js';
import { searchEvents, summarizeEvent } from '../domain/eventSearch.js';
import { newId } from '../domain/ids.js';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

function invalid(message) {
  throw new DomainError('VALIDATION', message);
}

function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object.`);
  }
}

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalid(`${label} must be a non-empty string.`);
  }
  return value.trim();
}

function requireIsoDate(value, label) {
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
    !Number.isFinite(Date.parse(
      dateTime && !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? `${value}Z` : value
    ))
  ) {
    invalid(`${label} must be a real date.`);
  }

  return value;
}

function normalizeCriteria(criteria) {
  const normalized = { ...criteria };
  if (typeof normalized.maxPriceCents === 'string') {
    if (!/^\d+$/.test(normalized.maxPriceCents)) {
      invalid('Maximum price must be a non-negative whole number of cents.');
    }
    normalized.maxPriceCents = Number(normalized.maxPriceCents);
  }
  if (typeof normalized.onlyAvailable === 'string') {
    if (normalized.onlyAvailable !== 'true' && normalized.onlyAvailable !== 'false') {
      invalid('onlyAvailable must be a boolean.');
    }
    normalized.onlyAvailable = normalized.onlyAvailable === 'true';
  }
  return normalized;
}

export function createEventService(repository) {
  return {
    async createEvent(details) {
      requireRecord(details, 'Event details');
      const event = {
        id: newId(),
        title: requireText(details.title, 'Event title'),
        city: requireText(details.city, 'Event city'),
        venue: requireText(details.venue, 'Event venue'),
        date: requireIsoDate(details.date, 'Event date'),
        published: false
      };
      return repository.createEvent(event);
    },

    async addTier(eventId, details) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      requireRecord(details, 'Ticket tier details');
      const name = requireText(details.name, 'Ticket tier name');
      if (!Number.isSafeInteger(details.capacity) || details.capacity < 1) {
        invalid('Capacity must be a positive whole number.');
      }
      if (!Number.isSafeInteger(details.priceCents) || details.priceCents < 0) {
        invalid('Price in cents must be a non-negative whole number.');
      }

      const tier = {
        id: newId(),
        eventId: event.id,
        name,
        priceCents: details.priceCents,
        capacity: details.capacity,
        sold: 0
      };
      await repository.createTier(tier);
      return { ...tier, seatsLeft: tier.capacity };
    },

    async publishEvent(eventId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      const tiers = await repository.listTiersForEvent(event.id);
      if (tiers.length === 0) {
        throw new DomainError(
          'INVALID_STATE',
          'An event must have at least one ticket tier before it can be published.'
        );
      }
      event.published = true;
      return repository.updateEvent(event);
    },

    async search(query = {}) {
      requireRecord(query, 'Search criteria');
      const criteria = normalizeCriteria(query);
      const events = (await repository.listEvents()).filter((event) => event.published);
      const summaries = await Promise.all(events.map(async (event) => {
        const tiers = await repository.listTiersForEvent(event.id);
        return summarizeEvent(event, tiers);
      }));
      return searchEvents(summaries, criteria, query.sort);
    }
  };
}
