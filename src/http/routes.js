import { DomainError } from '../domain/errors.js';
import { DECLINED_TOKEN, SUCCESS_TOKEN } from '../lib/mockPaymentGateway.js';
import { requireRole, requireUser } from './guards.js';

export function registerApiRoutes(router, { eventService, bookingService, repository }) {
  const attendee = async (request) =>
    requireRole(await requireUser({ request, repository }), 'attendee');
  const organizer = async (request) =>
    requireRole(await requireUser({ request, repository }), 'organizer');

  router.add(
    'POST',
    '/api/events',
    async ({ request, body }) =>
      eventService.createEvent(body, (await organizer(request)).id),
    { statusCode: 201 }
  );

  router.add(
    'PATCH',
    '/api/events/:id',
    async ({ request, params, body }) =>
      eventService.updateEvent(params.id, body, (await organizer(request)).id)
  );

  router.add('GET', '/api/events/mine', async ({ request }) =>
    eventService.listMyEvents((await organizer(request)).id)
  );

  router.add(
    'POST',
    '/api/events/:id/tiers',
    async ({ request, params, body }) =>
      eventService.addTier(params.id, body, (await organizer(request)).id),
    { statusCode: 201 }
  );

  router.add(
    'PATCH',
    '/api/events/:id/tiers/:tierId',
    async ({ request, params, body }) =>
      eventService.updateTier(
        params.id,
        params.tierId,
        body,
        (await organizer(request)).id
      )
  );

  router.add('POST', '/api/events/:id/publish', async ({ request, params }) =>
    eventService.publishEvent(params.id, (await organizer(request)).id));

  router.add('POST', '/api/events/:id/unpublish', async ({ request, params }) =>
    eventService.unpublishEvent(params.id, (await organizer(request)).id));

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
    async ({ request, body }) =>
      bookingService.bookTickets((await attendee(request)).id, body?.tierId, body?.quantity),
    { statusCode: 201 }
  );

  router.add('GET', '/api/bookings', async ({ request }) =>
    bookingService.listBookings((await attendee(request)).id)
  );

  router.add('GET', '/api/bookings/:reference', async ({ request, params }) =>
    bookingService.getBooking((await attendee(request)).id, params.reference)
  );

  router.add('POST', '/api/bookings/:reference/pay', async ({ request, params, body }) => {
    if (body?.decline !== undefined && typeof body.decline !== 'boolean') {
      throw new DomainError('VALIDATION', 'decline must be a boolean.');
    }
    return bookingService.payBooking(params.reference, (await attendee(request)).id, {
      paymentToken: body?.paymentToken ??
        (body?.decline === true ? DECLINED_TOKEN : SUCCESS_TOKEN)
    });
  });

  router.add('POST', '/api/bookings/:reference/cancel', async ({ request, params }) =>
    bookingService.cancelBooking(params.reference, (await attendee(request)).id)
  );

  return router;
}
