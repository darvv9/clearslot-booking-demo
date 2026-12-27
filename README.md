# ClearSlot — appointment booking concept

Independent AI-assisted portfolio prototype. A real local TypeScript HTTP API and SQLite database for appointment availability, booking and cancellation with a responsive browser interface. All reservations are fictional. Not a client project, medical product, or production system.

## Run (no external APIs, no dependencies, no charges)

Requires Node.js 24+.

```sh
npm test
npm start
```

Open http://127.0.0.1:3000. Choose a service, date and free timeslot, enter a **fictional name** and reserve. Try booking the same slot from another tab (returns HTTP 409). Cancel the first reservation to release the slot. Data persists in a local ignored SQLite file. Test database is in memory.

## Architecture

- `src/booking.ts`: domain validation, parameterized SQL and enforced exclusivity through a partial unique database index.
- `src/server.ts`: HTTP routes, JSON validation, body size limit and local static file serving.
- `public/`: interactive, responsive accessible client.
- `test/api.test.ts`: integration test against an ephemeral server and real SQLite in memory.
- `POST /api/bookings` produces a random cancellation code; SQLite stores a SHA-256 digest, and availability exposes no booking name or code.

| Method | Route | Behavior |
|---|---|---|
| GET | /api/services | List sample services |
| GET | /api/slots?date=2027-01-05 | Return availability only |
| POST | /api/bookings | Reserve a valid free timeslot, or 409 |
| POST | /api/cancel | Cancel with matching booking id and code |

### Tradeoffs and production boundaries
A single appointment resource is intentionally modeled. The unique index prevents overlapping identical 30-minute slots. A real system would model providers, timezone and service-specific durations, rate limiting, verified identities, permissions, audit logs, availability exceptions, notifications and operational monitoring. Never use this prototype for real appointments or health information. Do not expose the local server publicly; its default binding is localhost.

## Verification
`npm test` runs an actual integration test: initial availability, two simultaneous booking attempts (one succeeds), invalid input, no private details in availability, protected cancellation and slot reuse. Add smoke tests for deployment and mobile accessibility before extending to production.

Created with AI assistance for a portfolio evaluation; no client or employment claims.
