# Phase 6: web on the live transport

Goal: the browser talks to the real backend. The UI code does not change: it already used the `Transport` type, so this phase adds a second implementation and the behaviour around bad networks.

## `LiveTransport` (`apps/web/src/transport/live.ts`, package `socket.io-client` 4.8.4)
- **What:** Same `Transport` type as the mock. REST calls (`/api/me`, `users`, `rooms`, history, read) use `fetch`; sending, typing and `room:sync` use one Socket.IO connection.
- **Why:** Decision D-13/D-15 kept the UI independent of the network. Switching is one variable, `NEXT_PUBLIC_TRANSPORT` (`live` is now the default in `.env.example`; `mock` still works with no backend).
- **How:**
  - Every REST call and every socket event carries a new trace id (`x-trace-id` or `meta.traceId`). Error bodies become `AppError` with the code and field codes, so the existing code-to-text mapping works. A body that is not our error format becomes `INTERNAL`.
  - The socket is opened on the first `subscribe` and closed when the last listener leaves (after one tick, so React strict mode's double mount does not reconnect).
  - A new `GET /api/me` gives the signed-in user (the mock always said "alice").

## Tokens and reconnecting
- **What:** The socket `auth` option is a function. Socket.IO calls it on every connection attempt, and it fetches a fresh 15-minute token from `/api/socket-token`.
- **Why:** This one rule covers first connect, network loss, and token expiry. No timers or refresh code on the client.
- **How:**
  - Token expired: the server sends `auth:expired` and closes the socket. Socket.IO does not reconnect after a server close, so the transport calls `connect()` itself, which runs the auth function again.
  - No session (token route answers 401) or the server answers `UNAUTHENTICATED`: status `unauthenticated`, the socket is closed, and the chat screen sends the user to `/login`.
  - Other errors: status `connecting`, Socket.IO keeps retrying with back-off.

## Catching up after a gap
- **What:** `syncRooms` sends `room:sync` with the last `seq` per room, passes the answer through the normal "message received" path, and asks again while the server says `hasMore` (at most 20 rounds).
- **Why:** Live events are lost while disconnected. The server numbers messages per room, so a missing number is a reliable sign of a gap.
- **How:** It runs in two cases (`use-transport-events.ts`). 1) When the status becomes `online`, for every room. 2) When a live message arrives with a `seq` more than one above what the room has, for that room. The second case covers messages that arrive before the first sync finishes. The store merges by `clientMsgId`, so a message that arrives twice is shown once. A refused sync (rate limit) is ignored; the next gap triggers it again.

## Sending when the network is bad
- **What:** Optimistic send was already in the hooks. If the socket is not connected, or no ack arrives in 10 seconds, the message turns to "Not sent" with Retry.
- **Why:** Retrying is safe because the server ignores a repeated `clientMsgId` and returns the stored message. The offline chip (browser offline or transport not online) already existed.

## Browser errors to the server (`lib/report-error.ts`)
- **What:** `window` `error` and `unhandledrejection` events and the Next `error.tsx` boundary send `POST /api/client-log` with message, stack, page and a trace id.
- **Why:** D-10b: client crashes reach the same log as server errors.
- **How:** At most 10 reports per page load on the client (the server also limits per address). Send failures are ignored; reporting an error must not create another one.

## Tests
- **`live.test.ts` (16):** a fake socket drives the transport. REST: trace header, query building, error bodies, 204, non-JSON failure. Socket: token fetched per attempt, unauthenticated paths, retry on other errors, reconnect after a server close, event passthrough, close on last unsubscribe. Sending: ack, not connected, error ack, timeout, typing only when connected. Sync: ordered delivery with `hasMore` rounds, refusal.
- **`use-transport-events.test.tsx` (4):** sync on online, no sync with no rooms, sync on a seq gap and not on the next seq, refused sync does not break the app.
- **REST (+2):** `/api/me`.

## Checked live (Chrome, real web and messaging services)
Sign in as a seeded user, rooms and history from the database, unread numbers, a sent message, "typing", the bot reply, unread cleared on open. Then the messaging service was stopped, a message was written to the database, the service was started again: the open chat reconnected by itself and showed the missed message with no reload.

## Notes
- The test browser dropped the session cookie after a minute or two a few times (the server then saw no cookie at all). It happens with the app's own cookies only in this automation profile and is not seen with curl. The outage check was done in one short window after signing in.
- The real socket is not covered by a web test (no server in the web test project); the messaging tests cover the server side, and the fake-socket tests cover the client side.
