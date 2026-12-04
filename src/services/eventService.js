import { DomainError } from '../domain/errors.js';
import { searchEvents, summarizeEvent } from '../domain/eventSearch.js';
import { newId } from '../domain/ids.js';
import {
  invalid,
  requireIsoDate,
  requireNonNegativeSafeInteger,
  requirePositiveSafeInteger,
  requireRecord,
  requireText
} from '../domain/validation.js';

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
      requirePositiveSafeInteger(details.capacity, 'Capacity');
      requireNonNegativeSafeInteger(details.priceCents, 'Price in cents');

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
