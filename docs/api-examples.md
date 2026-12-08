# API examples (Build 7)

Start the server after setting `JWT_SECRET`. In PowerShell, create a local secret
and keep it out of source control:

```powershell
$env:JWT_SECRET = node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
npm start
```

The server listens at http://localhost:3000. The full API reference is at
http://localhost:3000/docs.

## Sign up and log in

Sign up returns a user and a signed bearer token. A role may be `attendee`,
`organizer`, or `staff`; omitting it creates an attendee. A password must be at
least eight characters.

```bash
curl -s -X POST http://localhost:3000/api/auth/signup \
  -H 'content-type: application/json' \
  -d '{"email":"organizer@example.test","password":"replace-with-a-password","role":"organizer"}'
```

Copy the `token` from the response into `ORGANIZER_TOKEN`. Sign up an attendee
the same way, using a distinct email and the `attendee` role, and copy that
token into `ATTENDEE_TOKEN`. Never paste a real password into a shared log or
commit it to the project.

Log in later to receive a fresh token:

```bash
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"organizer@example.test","password":"replace-with-a-password"}'
```

Use the token on protected routes as
`Authorization: Bearer <token>`. `GET /api/auth/me` returns the authenticated
account without its password or password hash.

For the Hoppscotch collection, import the environment and paste the two login
tokens into its secret `organizerToken` and `userToken` variables.

## Errors

Every error has this shape:

```json
{ "error": { "code": "SOLD_OUT", "message": "Only 1 ticket(s) left in General" } }
```

| Code | Status | When |
|---|---:|---|
| `VALIDATION`, `INVALID_JSON` | 400 | Input is missing or invalid |
| `UNAUTHENTICATED` | 401 | Bearer token is missing, invalid, or expired |
| `INVALID_CREDENTIALS` | 401 | Email is unknown or password is wrong |
| `PAYMENT_DECLINED` | 402 | Mock card declined; booking stays pending |
| `FORBIDDEN` | 403 | Role is not allowed, or organizer does not own the event |
| `NOT_FOUND` | 404 | Resource does not exist or booking belongs to another attendee |
| `EMAIL_TAKEN` | 409 | Email is already registered |
| `SOLD_OUT`, `INVALID_STATE`, `INVALID_TRANSITION` | 409 | Request conflicts with current state |

## Create and publish an event (organizer)

```bash
curl -s -X POST http://localhost:3000/api/events \
  -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Landmark Centre","startsAt":"2026-12-05T17:00:00Z"}'
```

Copy the returned event id into `EVENT_ID`, then create a tier. `priceCents` is
whole cents (or kobo): 500000 is 5,000.00.

```bash
curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/tiers" \
  -H 'content-type: application/json' -H "Authorization: Bearer $ORGANIZER_TOKEN" \
  -d '{"name":"General","priceCents":500000,"capacity":100}'
curl -s -X POST "http://localhost:3000/api/events/$EVENT_ID/publish" \
  -H "Authorization: Bearer $ORGANIZER_TOKEN"
```

An event without a tier cannot be published. Only its organizer can add tiers,
publish, or unpublish it.

## Search and view events (public)

Search query parameters are optional: `q`, `city`, `from`, `to`,
`maxPriceCents`, `onlyAvailable=true`, and `sort` (`date`, `price`, or
`availability`).

```bash
curl -s 'http://localhost:3000/api/events?city=lagos&maxPriceCents=600000&sort=price'
curl -s "http://localhost:3000/api/events/$EVENT_ID"
```

## Book, pay, list, and cancel (attendee)

```bash
curl -s -X POST http://localhost:3000/api/bookings \
  -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d "{\"tierId\":\"$TIER_ID\",\"quantity\":2}"
```

The response contains a booking reference; store it in `REF`.
`GET /api/bookings` lists only the signed-in attendee's bookings.

```bash
curl -s http://localhost:3000/api/bookings \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
curl -s "http://localhost:3000/api/bookings/$REF" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

The mock payment token `tok_success` pays; `tok_declined` declines:

```bash
curl -s -X POST "http://localhost:3000/api/bookings/$REF/pay" \
  -H 'content-type: application/json' -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"paymentToken":"tok_success"}'
curl -s -X POST "http://localhost:3000/api/bookings/$REF/cancel" \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

Another attendee sees `NOT_FOUND` when reading or cancelling the booking.

## Health check

```bash
curl -s http://localhost:3000/health
```
