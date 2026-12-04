import { DomainError } from '../domain/errors.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { newId, newReference } from '../domain/ids.js';
import { requireQuantity, requireText } from '../domain/validation.js';
import { SUCCESS_TOKEN } from '../lib/mockPaymentGateway.js';

function requireUserId(userId) {
  return requireText(userId, 'User id');
}

function requireBooking(booking, reference) {
  if (!booking) {
    throw new DomainError('NOT_FOUND', `Booking "${reference}" was not found.`);
  }
  return booking;
}

function requireOwner(booking, userId) {
  if (booking.userId !== userId) {
    throw new DomainError('FORBIDDEN', 'Only the attendee who made this booking can change it.');
  }
}

export function createBookingService(repository, paymentGateway) {
  return {
    async bookTickets(userId, tierId, quantity) {
      const attendeeId = requireUserId(userId);
      requireQuantity(quantity);

      const tier = await repository.getTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier "${tierId}" was not found.`);
      const event = await repository.getEvent(tier.eventId);
      if (!event) throw new DomainError('CONFLICT', 'The ticket tier has no event.');
      if (!event.published) {
        throw new DomainError('INVALID_STATE', 'Tickets can only be booked for published events.');
      }
      if (tier.capacity - tier.sold < quantity) {
        throw new DomainError('SOLD_OUT', 'There are not enough tickets remaining.');
      }

      const totalCents = tier.priceCents * quantity;
      if (!Number.isSafeInteger(totalCents)) {
        throw new DomainError('VALIDATION', 'Booking total exceeds the supported whole-cent range.');
      }

      let reference = newReference();
      while (await repository.getBookingByReference(reference)) {
        reference = newReference();
      }

      const booking = {
        id: newId(),
        reference,
        userId: attendeeId,
        eventId: event.id,
        tierId: tier.id,
        quantity,
        totalCents,
        status: 'pending'
      };
      tier.sold += quantity;
      await repository.updateTier(tier);
      return repository.createBooking(booking);
    },

    async payBooking(reference, userId, { paymentToken = SUCCESS_TOKEN } = {}) {
      const attendeeId = requireUserId(userId);
      if (typeof paymentToken !== 'string' || paymentToken.trim().length === 0) {
        throw new DomainError('VALIDATION', 'A non-empty payment token is required.');
      }
      const booking = requireBooking(
        await repository.getBookingByReference(reference),
        reference
      );
      requireOwner(booking, attendeeId);
      assertTransition(booking.status, 'paid');

      const result = await paymentGateway.charge({
        amountCents: booking.totalCents,
        paymentToken,
        idempotencyKey: booking.reference
      });
      if (result.status === 'declined') {
        throw new DomainError('PAYMENT_DECLINED', 'The mock payment was declined.');
      }
      if (result.status !== 'succeeded') {
        throw new Error('The mock payment gateway returned an unknown result.');
      }

      booking.status = 'paid';
      return repository.updateBooking(booking);
    },

    async cancelBooking(reference, userId) {
      const attendeeId = requireUserId(userId);
      const booking = requireBooking(
        await repository.getBookingByReference(reference),
        reference
      );
      requireOwner(booking, attendeeId);
      assertTransition(booking.status, 'cancelled');
      if (booking.status !== 'pending') {
        throw new DomainError('INVALID_TRANSITION', 'Only unpaid bookings can be cancelled.');
      }

      const tier = await repository.getTier(booking.tierId);
      if (!tier || tier.sold < booking.quantity) {
        throw new DomainError(
          'CONFLICT',
          'Inventory is inconsistent; cancellation was not applied.'
        );
      }

      tier.sold -= booking.quantity;
      booking.status = 'cancelled';
      await repository.updateTier(tier);
      return repository.updateBooking(booking);
    }
  };
}
