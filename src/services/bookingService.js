import { DomainError } from '../domain/errors.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { newId, newReference } from '../domain/ids.js';
import {
  requireQuantity,
  requireRecord,
  requireText
} from '../domain/validation.js';
import { SUCCESS_TOKEN } from '../lib/mockPaymentGateway.js';

function toPublicBooking(booking) {
  const { id, userId, chargeId, ...visible } = booking;
  return { ...visible, amountCents: booking.totalCents };
}

function requireUserId(userId) {
  return requireText(userId, 'User id');
}

export function createBookingService(
  repositoryOrOptions,
  paymentGateway,
  now = () => new Date()
) {
  const options = paymentGateway === undefined && repositoryOrOptions?.repository
    ? repositoryOrOptions
    : { repository: repositoryOrOptions, paymentGateway, now };
  const repository = options.repository;
  paymentGateway = options.paymentGateway;
  now = options.now ?? (() => new Date());

  async function getOwnBooking(actorId, reference) {
    const code = requireText(reference, 'Booking reference').toUpperCase();
    const booking = await repository.getBookingByReference(code);
    if (!booking) throw new DomainError('NOT_FOUND', `Booking "${code}" was not found.`);
    if (booking.userId !== actorId) {
      throw new DomainError('NOT_FOUND', `Booking "${code}" was not found.`);
    }
    return booking;
  }

  async function uniqueReference() {
    let reference;
    do {
      reference = newReference();
    } while (await repository.getBookingByReference(reference));
    return reference;
  }

  async function book(actorId, input) {
    const userId = requireUserId(actorId);
    requireRecord(input, 'Request body');
    const tierId = requireText(input.tierId, 'Tier id');
    const { quantity } = input;
    requireQuantity(quantity);

    const tier = await repository.getTier(tierId);
    if (!tier) throw new DomainError('NOT_FOUND', `Ticket tier "${tierId}" was not found.`);
    const event = await repository.getEvent(tier.eventId);
    if (!event || !event.published) {
      throw new DomainError('INVALID_STATE', 'This event is not open for booking.');
    }
    if (event.ownerId === userId) {
      throw new DomainError('FORBIDDEN', 'Organizers cannot purchase tickets for their own event.');
    }

    const amountCents = tier.priceCents * quantity;
    if (!Number.isSafeInteger(amountCents)) {
      throw new DomainError('VALIDATION', 'Booking total exceeds the supported whole-cent range.');
    }

    const reserved = await repository.reserveTierSeats(tier.id, quantity);
    if (!reserved) {
      throw new DomainError('SOLD_OUT', `Not enough tickets left in ${tier.name}.`);
    }

    const booking = {
      id: newId(),
      reference: await uniqueReference(),
      userId,
      eventId: event.id,
      tierId: tier.id,
      quantity,
      totalCents: amountCents,
      status: 'pending',
      createdAt: now().toISOString()
    };
    return toPublicBooking(await repository.createBooking(booking));
  }

  async function getBooking(actorId, reference) {
    return toPublicBooking(await getOwnBooking(requireUserId(actorId), reference));
  }

  async function listBookings(actorId) {
    const userId = requireUserId(actorId);
    const bookings = await repository.listBookingsByUserId(userId);
    return { bookings: bookings.map(toPublicBooking) };
  }

  async function pay(actorId, reference, input) {
    const booking = await getOwnBooking(requireUserId(actorId), reference);
    assertTransition(booking.status, 'paid');
    const paymentToken = requireText(input?.paymentToken, 'Payment token');

    const charge = await paymentGateway.charge({
      amountCents: booking.totalCents,
      paymentToken,
      idempotencyKey: booking.reference
    });
    if (charge.status === 'declined') {
      throw new DomainError('PAYMENT_DECLINED', 'The card was declined. Try another card.');
    }
    if (charge.status !== 'succeeded') {
      throw new Error('The payment gateway returned an unknown result.');
    }

    const paid = {
      ...booking,
      status: 'paid',
      chargeId: charge.chargeId,
      paidAt: now().toISOString()
    };
    return toPublicBooking(await repository.updateBooking(paid));
  }

  async function cancel(actorId, reference) {
    const booking = await getOwnBooking(requireUserId(actorId), reference);
    assertTransition(booking.status, 'cancelled');
    if (booking.status !== 'pending') {
      throw new DomainError('INVALID_STATE', 'Only unpaid bookings can be cancelled for now.');
    }

    const tier = await repository.getTier(booking.tierId);
    if (!tier || tier.sold < booking.quantity) {
      throw new DomainError(
        'CONFLICT',
        'Inventory is inconsistent; cancellation was not applied.'
      );
    }

    await repository.updateTier({ ...tier, sold: tier.sold - booking.quantity });
    const cancelled = {
      ...booking,
      status: 'cancelled',
      cancelledAt: now().toISOString()
    };
    return toPublicBooking(await repository.updateBooking(cancelled));
  }

  return {
    book,
    getBooking,
    listBookings,
    pay,
    cancel,
    bookTickets: (userId, tierId, quantity) => book(userId, { tierId, quantity }),
    payBooking: (reference, userId, { paymentToken = SUCCESS_TOKEN } = {}) =>
      pay(userId, reference, { paymentToken }),
    cancelBooking: (reference, userId) => cancel(userId, reference)
  };
}
