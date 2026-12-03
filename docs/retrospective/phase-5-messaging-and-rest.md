# Phase 5: messaging service and REST routes

Goal: a real backend for the chat. Writing and live delivery go through the messaging service (Socket.IO); lists, history and room creation go through REST routes in the web app. Both use the same database rules and the same error format.

## Messaging service (`apps/messaging`, packages `socket.io` 4.8.4, `tsx`)
- **What:** A Node HTTP server with Socket.IO on top (no web framework), plus `GET /healthz`. Files: `config.ts` (environment), `server.ts` (HTTP, auth, connection, room pushes, shutdown), `handlers.ts` (the three client events), `bot.ts`, `rate-limit.ts`, `types.ts`, `main.ts` (start, signals).
- **Why:** Decision D-02: realtime and sending belong in a separate process that can scale and restart on its own; the web app only does request and response work. `tsx` runs the TypeScript directly because the workspace packages ship TypeScript source (no build step), so it is a runtime dependency here.
- **How, per connection:**
  - The handshake carries the 15-minute token. The service verifies it with the shared `verifySocketToken` (public keys from `JWT_PUBLIC_KEYS`) and loads the user's rooms in the middleware, so by the time the client is "connected" the socket has already joined `user:<id>` and every `room:<id>`. Nothing the client sends right after connecting can be missed.
  - A timer fires when the token runs out: the server sends `auth:expired` and disconnects, and the client fetches a new token and reconnects (phase 6).
  - Origin check: a browser origin other than `WEB_ORIGIN` is refused (a WebSocket is not covered by CORS, so this is checked by hand). Clients that send no origin (scripts, tests) still need a valid token.
  - Payloads are capped at 100 kB.

## The three events (`handlers.ts`)
- **`message:send`:** rate limit, then validate with the shared contract (`messageText` trims, normalises and strips control characters), then `messagesRepo.send`. The repository checks membership (`FORBIDDEN`), locks the room row, repeats nothing for a known `clientMsgId` and gives the next `seq`. After the commit the message goes to everyone in the room, including the sender's other tabs. A repeat send (same `clientMsgId`) returns the stored message and is **not** broadcast again. The ack is `{ clientMsgId, id, seq, createdAt }`.
- **`room:sync`:** for each room the client names, the messages after its last `seq` (at most 200, with `hasMore`). Rooms the user is not in are left out of the answer, so it does not reveal whether a room exists.
- **`typing`:** not stored; sent to the other members only. If the sender is not in the room or is over the limit, it is dropped quietly (no ack exists for it and a flood should not cause log spam).
- **Errors:** every event runs inside one wrapper that sets the trace context (`traceId` from `meta.traceId` if it is a UUID, else a new one), logs the failure once (expected errors as warnings, unexpected ones with the stack), and answers `{ ok: false, error: { code, fields?, requestId } }`. Unexpected errors reach the client only as `INTERNAL`. An event sent without an ack callback cannot crash the server.

## Rate limits (`rate-limit.ts`)
- **What:** A token bucket per user and event. `RATE_MESSAGE_SEND=10/10`, `RATE_TYPING=5/5`, `RATE_SYNC=5/10` mean "events per seconds".
- **Why:** The limit is checked before the payload is validated, so a stream of invalid messages is limited too. The values come from the environment so deployments can tune them.
- **Known limit:** state is in memory, per instance (see "scaling" below).

## The bot (`bot.ts`)
- **What:** In any room the bot user is a member of, a message from someone else gets a short "typing" signal and a reply 1 to 2 seconds later. The reply goes through the same database call and the same broadcast as a human message. The bot never answers itself.
- **Why:** Decision D-14a: the bot is server logic, and every user has a bot room in the seed. The delay is injectable so tests do not wait.
- **How:** The bot user is looked up once at start. Pending replies are cleared on shutdown; a failure while replying is logged, never thrown.

## New rooms reach everyone live (`room_added`)
- **What:** When `roomsRepo.createRoom` makes a new room it runs `pg_notify('room_added', roomId)` inside its transaction. The messaging service listens on that channel; for every member it joins their sockets to the room and sends `room:added` with the room as that member sees it.
- **Why:** The web app creates rooms (REST) but the sockets live in the messaging process. Postgres `NOTIFY` is delivered only after the transaction commits, needs no new endpoint, secret or network path between the two services, and still works with several messaging instances.
- **How:** A repeated direct-room request creates nothing and sends nothing. `db` got `listen`, `listMemberIds` and a `ping` for the health check.

## REST routes (`apps/web/src/app/api`)
- **What:** `GET/POST /api/rooms`, `GET /api/rooms/:id/messages` (`before` and `limit`, newest page first, ascending inside the page), `POST /api/rooms/:id/read`, `GET /api/users`, `POST /api/client-log`. All use `withApiHandler`, `requireUserId`, and `parseInput` (shared zod schemas, errors with field codes).
- **Why:** Decision D-02: one copy of the access rules, in the `db` repositories. The routes are thin: read the session, validate, call a repository.
- **How:** `POST /api/rooms` answers 201 for a new room and 200 when a direct room already exists. Reading history in a room you are not in is `FORBIDDEN`, also for a room that does not exist. `read` never moves backwards or past the last message. `client-log` needs no session (it must work on the login page), is limited to 30 per minute per address, and writes the browser error to the server log with the browser's trace id. The generic attempt limiter used for login moved to `server/attempt-limit.ts` because both use it.

## Tests (API tests against a real database, decision D-16)
- **Messaging (28):** a harness starts the real server on a free port against the test Postgres and connects real `socket.io-client` sockets with real signed tokens. Covered: health check; refused connections (no token, junk, wrong key, expired, foreign origin); `auth:expired`; send (broadcast to members and sender, dedup with one broadcast, gap-free `seq` under 20 parallel sends, non-member `FORBIDDEN` with no broadcast, empty and oversize text with the field, malformed payloads, events without an ack, trace id passthrough and replacement); rate limits for send, sync and typing; sync after a gap, the 200 cap with `hasMore`, rooms the user is not in; typing reach; the bot (typing, one reply, no loop, quiet in other rooms); `room:added` (all members, joined sockets receive live messages, outsiders get nothing); rooms joined at connect; config parsing; the limiter.
- **REST (17):** all routes called directly against the test database: 401 for each route, list contents and unread numbers, direct room 201 then 200 from either side, group creation, `NOT_FOUND`, validation with fields and broken JSON, history paging and default size, bad limits and cursors, `FORBIDDEN`, read marks (forward only, clamped), user list without me and the bot, `client-log` (no session, validation, per-address limit).
- **Database (+2):** the room notification fires once (and not for an existing direct room); `listMemberIds`.
- The root `pnpm test` now runs packages one after another (`--workspace-concurrency=1`), because the database, messaging and web tests share one test database.

## Checked live
Web and messaging started for real: web sign-in, `GET /api/socket-token`, a Socket.IO client connected with that token (a junk token was refused), a message to the bot room was acked, the bot's typing signal and reply arrived, empty text was refused with `VALIDATION`, and the same messages showed up in `GET /api/rooms/:id/messages`.

## Not done / for later
- One messaging instance only: rate limits, the socket rooms and the bot timers are in memory. More instances need the Socket.IO Redis adapter and shared limits (README scaling notes).
- The browser does not send its errors to `client-log` yet (phase 6, with the live transport).
- Favourites (the `isFavourite` flag exists, there is no route yet) are part of the phase 7 tabs.
