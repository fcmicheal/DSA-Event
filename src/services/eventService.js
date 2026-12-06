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

function publicEvent(event) {
  const { ownerId, ...visible } = event;
  const startsAt = event.startsAt ?? event.date;
  return {
    ...visible,
    startsAt,
    status: event.published ? 'published' : 'draft'
  };
}

function assertEventOwner(event, ownerId) {
  if (event.ownerId !== ownerId) {
    throw new DomainError('FORBIDDEN', 'Only the organizer who created this event can do that.');
  }
}

export function createEventService(repository) {
  return {
    async createEvent(details, ownerId) {
      requireRecord(details, 'Event details');
      const startsAt = requireIsoDate(
        details.startsAt ?? details.date,
        'Event start time'
      );
      const event = {
        id: newId(),
        title: requireText(details.title, 'Event title'),
        city: requireText(details.city, 'Event city'),
        venue: requireText(details.venue, 'Event venue'),
        startsAt,
        date: startsAt,
        ownerId: requireText(ownerId, 'User id'),
        published: false
      };
      return publicEvent(await repository.createEvent(event));
    },

    async addTier(eventId, details, ownerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      assertEventOwner(event, ownerId);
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

    async publishEvent(eventId, ownerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      assertEventOwner(event, ownerId);
      const tiers = await repository.listTiersForEvent(event.id);
      if (tiers.length === 0) {
        throw new DomainError(
          'INVALID_STATE',
          'An event must have at least one ticket tier before it can be published.'
        );
      }
      event.published = true;
      return publicEvent(await repository.updateEvent(event));
    },

    async unpublishEvent(eventId, ownerId) {
      const event = await repository.getEvent(eventId);
      if (!event) throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      assertEventOwner(event, ownerId);
      event.published = false;
      return publicEvent(await repository.updateEvent(event));
    },

    async getEvent(eventId) {
      const event = await repository.getEvent(eventId);
      if (!event || !event.published) {
        throw new DomainError('NOT_FOUND', `Event "${eventId}" was not found.`);
      }
      const tiers = await repository.listTiersForEvent(event.id);
      return {
        ...publicEvent(event),
        tiers: tiers.map((tier) => ({
          ...tier,
          seatsLeft: tier.capacity - tier.sold
        }))
      };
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
