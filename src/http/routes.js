import { DomainError } from '../domain/errors.js';
import { DECLINED_TOKEN, SUCCESS_TOKEN } from '../lib/mockPaymentGateway.js';

function requireUserId(request) {
  const userId = request.headers['x-user-id'];
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new DomainError('UNAUTHENTICATED', 'The x-user-id header is required.');
  }
  return userId.trim();
}

export function registerApiRoutes(router, { eventService, bookingService }) {
  router.add(
    'POST',
    '/api/events',
    ({ request, body }) => eventService.createEvent(body, requireUserId(request)),
    { statusCode: 201 }
  );

  router.add(
    'POST',
    '/api/events/:id/tiers',
    ({ request, params, body }) =>
      eventService.addTier(params.id, body, requireUserId(request)),
    { statusCode: 201 }
  );

  router.add('POST', '/api/events/:id/publish', ({ request, params }) =>
    eventService.publishEvent(params.id, requireUserId(request))
  );

  router.add('POST', '/api/events/:id/unpublish', ({ request, params }) =>
    eventService.unpublishEvent(params.id, requireUserId(request))
  );

  router.add('GET', '/api/events', async ({ request }) => {
    const url = new URL(request.url, 'http://localhost');
    const events = await eventService.search(Object.fromEntries(url.searchParams.entries()));
    return { events };
  });

  router.add('GET', '/api/events/:id', ({ params }) =>
    eventService.getEvent(params.id)
  );

  router.add(
    'POST',
    '/api/bookings',
    ({ request, body }) =>
      bookingService.bookTickets(requireUserId(request), body?.tierId, body?.quantity),
    { statusCode: 201 }
  );

  router.add('GET', '/api/bookings/:reference', ({ request, params }) =>
    bookingService.getBooking(requireUserId(request), params.reference)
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
