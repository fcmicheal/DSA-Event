import { DomainError } from '../domain/errors.js';
import { DECLINED_TOKEN, SUCCESS_TOKEN } from '../lib/mockPaymentGateway.js';

function requireUserId(request) {
  const userId = request.headers['x-user-id'];
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new DomainError('VALIDATION', 'The x-user-id header is required.');
  }
  return userId.trim();
}

export function registerApiRoutes(router, { eventService, bookingService }) {
  router.add('POST', '/api/events', ({ body }) => eventService.createEvent(body));

  router.add('POST', '/api/events/:id/tiers', ({ params, body }) =>
    eventService.addTier(params.id, body)
  );

  router.add('POST', '/api/events/:id/publish', ({ params }) =>
    eventService.publishEvent(params.id)
  );

  router.add('GET', '/api/events', ({ request }) => {
    const url = new URL(request.url, 'http://localhost');
    return eventService.search(Object.fromEntries(url.searchParams.entries()));
  });

  router.add('POST', '/api/bookings', ({ request, body }) =>
    bookingService.bookTickets(requireUserId(request), body?.tierId, body?.quantity)
  );

  router.add('POST', '/api/bookings/:reference/pay', ({ request, params, body }) => {
    if (body?.decline !== undefined && typeof body.decline !== 'boolean') {
      throw new DomainError('VALIDATION', 'decline must be a boolean.');
    }
    return bookingService.payBooking(params.reference, requireUserId(request), {
      paymentToken: body?.paymentToken ??
        (body?.decline === true ? DECLINED_TOKEN : SUCCESS_TOKEN)
    });
  });

  router.add('POST', '/api/bookings/:reference/cancel', ({ request, params }) =>
    bookingService.cancelBooking(params.reference, requireUserId(request))
  );

  return router;
}
