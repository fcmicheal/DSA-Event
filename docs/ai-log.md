# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 2

### Prompt 1: Build 2 prompt (docs/build-2.md)
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**

### Prompt 2:
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**

## Build 3

### Prompt 1: Build 3 prompt (docs/build-3.md)
- **What I asked:** Add the architecture diagrams, booking state machine, Node HTTP router/server, configuration, startup script, and tests.
- **What came back:** A layered architecture document, explicit booking transitions, static-file HTTP server, `/health` route, startup configuration, and `node:test` coverage.
- **What was wrong (or "nothing"):** The first server draft relied on an implicit response/request property for HEAD handling and had redundant error-status logic; both were simplified. Added a regression test proving static requests cannot escape `public/`.

## Build 4

### Prompt 1: Build 4 prompt (docs/build-4.md)
- **What I asked:** The Build 4 prompt: an in-memory repository, event and booking services, a mock payment gateway, the API routes, `docs/api-examples.md` and API tests that start the real server.
- **What came back:** `src/repositories/memory.js`, `src/services/eventService.js`, `src/services/bookingService.js`, `src/lib/mockPaymentGateway.js`, `src/http/routes.js`, wiring in `src/server.js`, an error-code-to-status map in `src/http/app.js`, `docs/api-examples.md` and `test/api.test.js`.
- **What was wrong (or "nothing"):** In the Build 3 code, every DomainError came back as 400, so `SOLD_OUT` and `NOT_FOUND` would have had the wrong status; added one code-to-status map in `app.js`. The validation helpers lived privately inside `inventory.js`, so reusing them meant moving them to `src/domain/validation.js` rather than copying. Known gap left on purpose: two bookings at the same moment can both take the last seat (Build 5). *(My own review: add what you find when you read the code.)*
- **Rules I was unsure about:** whether `venue` is required (kept optional, as in Build 2); whether a stranger paying someone else's booking should get 403 or 404 (chose 403 `FORBIDDEN`); added `unpublish`, `GET /api/events/:id` and `GET /api/bookings/:reference`, which the prompt did not list but S04 and the curl examples need.

## Build 5

### Prompt 1: move to SQLite and reproduce the problem (docs/build-5.md)
- **What I asked:** `src/db/schema.sql` and `src/db/connection.js` on `node:sqlite`, a SQLite repository with the same methods as `memory.js`, `scripts/seed.js`, and `scripts/oversell-demo.js` firing 50 bookings at the last seat with `Promise.all`.
- **What came back:** The schema (users, events, ticket_tiers, bookings with PRIMARY KEY, FOREIGN KEY, UNIQUE and CHECK, including `CHECK (sold >= 0 AND sold <= capacity)`), `src/repositories/sqlite.js` with prepared `?` statements, the seed and oversell scripts, and `seed`/`oversell` in `package.json`.
- **What was wrong (or "nothing"):** The CHECK on `sold` did **not** catch the bug: every racing request saved `sold = 9 + 1 = 10`, so the column looked right while 50 bookings existed for 1 seat (a lost update). The demo had to count rows in `bookings`, not just read `sold`. SQLite also ignores FOREIGN KEY unless `PRAGMA foreign_keys = ON` is set on every connection. There is no signup yet, so bookings would fail their FOREIGN KEY on `users`; the repository inserts a bare user row the first time an id is seen (`INSERT OR IGNORE`).
- **Rules I was unsure about:** whether `users` should exist before Build 7 (kept it, with name, email and role empty for now).

### Prompt 2: fix it
- **What I asked:** Reserve seats with one atomic UPDATE and use the changed-row count; add `test/oversell.test.js`; show the demo before and after.
- **What came back:** `reserveSeats` and `releaseSeats` in both repositories, `bookingService.book` using `reserveSeats` instead of read-check-write, `cancel` using `releaseSeats`, and the oversell test. Demo before: 50 succeeded, 59 bookings for 10 seats. After: 1 succeeded, 49 `SOLD_OUT`, 10 bookings for 10 seats.
- **Why a lock variable or a second check does not work:** A second check reads the same stale number, because every request can read before any of them writes; checking twice only makes the gap smaller, not gone. A lock variable lives in one Node process, so a second server process (or a script writing to the same database) never sees it, and a forgotten unlock after an error blocks every later booking.
- **What was wrong (or "nothing"):** If saving the booking failed after the seat was taken, the seat stayed taken forever; added a `releaseSeats` in a `catch`. I checked that the test fails without the fix by putting the Build 4 lines back: all 4 oversell tests failed, then passed again with the fix. Known gap for Build 8: two cancel requests at the same moment could both pass the status check (refunds must release seats exactly once).

## Build 6

### Prompt 1: Build 6 prompt (docs/build-6.md)
- **What I asked:** Add browser event browsing, filtering, event details, ticket booking and mock payment in plain HTML, CSS and JavaScript modules using a mock API facade.
- **What came back:** The event pages, accessible DOM helper, mock data/API, responsive styles, a ten-minute seat countdown and focused tests for search, booking, and payment retry.
- **What was wrong (or "nothing"):** Nothing found in the browser walkthrough; search and city filtering, sold-out handling, countdown, declined-card retry and successful payment worked. Added automated mock API tests as a regression check.
- **Rules I was unsure about:** The prompt does not set a seat-hold duration, so I chose ten minutes for this mock checkout; the real API's expiry behavior remains for Build 8.

## Build 7

### Prompt 1: Build 7 prompt (docs/build-7.md)
- **What I asked:** Add scrypt password hashing, expiring HS256 bearer tokens, signup/login/current-user routes, server-side role and ownership guards, a fetch-based frontend with login/tickets/organizer pages, and authentication/privacy tests.
- **What came back:** Persistent user roles and password hashes, bearer-token auth, private booking routes, an organizer event workflow, attendee ticket listing, updated API docs, and tests for credentials, bad/expired tokens, roles, booking privacy, and SQLite migration.
- **What was wrong (or "nothing"):** The first full run still expected `FORBIDDEN` for cross-attendee booking access and the OpenAPI entry initially nested the booking-list operation incorrectly; updated privacy expectations to `NOT_FOUND`, corrected the spec, and reran all tests successfully.
- **Rules I was unsure about:** The signup role is optional and defaults to `attendee` per S01; explicit roles are limited to the requested three. The older Build 7 criterion said `FORBIDDEN` for another attendee's booking, but the explicit prompt says `NOT_FOUND`, so the implementation follows `NOT_FOUND`.

### Prompt 2: separate login and sign-up flow
- **What I asked:** Make Login the initial auth view, provide a separate Sign-Up page, do not log users in after signup, show an account-created confirmation with a Login button, and provide Logout after login.
- **What came back:** Separate login and signup pages, signup without saving a session token, a confirmation state linking back to Login, and Logout controls on the attendee and organizer views that appear only for a valid session with the matching role.
- **What was wrong (or "nothing"):** The original page displayed both forms at once and automatically saved the signup token; the Logout control was also visible while logged out. Updated the flow and verified signup, manual login, logout, and all 49 tests.

### Prompt 3: persistent editable organizer drafts
- **What I asked:** Make a created event draft persist with its name and ID in the ticket-tier and publishing section, keep added tiers visible and editable with the event until publish, and use the browser timezone.
- **What came back:** Session-backed organizer draft state, event and tier edit actions, persisted draft cards, timezone-aware datetime-local values, and API update routes for unpublished event and tier drafts.
- **What was wrong (or "nothing"):** The previous page stored only the event ID and could not restore event details or tier drafts after refresh; session state now stores the complete draft, update endpoints keep server records editable, and publishing clears the draft.
- **Rules I was unsure about:** None.

