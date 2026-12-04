# Build 4 API examples

Start the server with `npm start`. The API listens at `http://localhost:3000`.
Replace the placeholder ids and reference below with values from the responses.

## Create an event

```bash
curl -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Civic Hall","date":"2026-12-05"}'
```

## Add a ticket tier

```bash
curl -X POST http://localhost:3000/api/events/EVENT_ID/tiers \
  -H "Content-Type: application/json" \
  -d '{"name":"General","priceCents":1250,"capacity":100}'
```

## Publish the event

```bash
curl -X POST http://localhost:3000/api/events/EVENT_ID/publish
```

## Search published events

```bash
curl "http://localhost:3000/api/events?q=tech&city=lagos&from=2026-12-01&to=2026-12-31&maxPriceCents=2000&onlyAvailable=true&sort=price"
```

## Book tickets for cancellation

This pending booking is the one used by the cancellation example.

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"tierId":"TIER_ID","quantity":1}'
```

## Cancel an unpaid booking

```bash
curl -X POST http://localhost:3000/api/bookings/CANCEL_BOOKING_REFERENCE/cancel \
  -H "x-user-id: attendee-1"
```

## Book tickets for payment

Use the reference returned here for the payment example.

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"tierId":"TIER_ID","quantity":2}'
```

## Pay for a booking

The mock gateway succeeds with `tok_success`. Use `tok_declined` (or any other
token) to simulate a decline; the booking remains pending and can be retried.

```bash
curl -X POST http://localhost:3000/api/bookings/PAY_BOOKING_REFERENCE/pay \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"paymentToken":"tok_success"}'
```
