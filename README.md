# Chat

A small full-stack chat application: a sidebar with chats, a message pane, sending with
validation, a server-side bot, real authentication and realtime delivery.

- **Frontend:** React 19 + Next.js 16 (App Router), Zustand, Tailwind CSS, TanStack Virtual.
- **Backend:** Node.js + TypeScript, Socket.IO, Next.js route handlers, Drizzle ORM, Postgres.
- **Shared:** one Zod contract package used by the browser, the REST API, the socket server and
  the generated OpenAPI document.

```
                 ┌──────────────────────────────┐
  browser ──────▶│ Next.js (web, :3000)         │──▶ Postgres (:5432)
   REST + SSR    │  /chat/:id, /login           │      ▲
                 │  /api/* (REST + NextAuth)    │      │ LISTEN/NOTIFY
                 │  signs 15-min socket tokens  │      │ (room_added)
                 └──────────────┬───────────────┘      │
                                │ socket.io + token    │
                 ┌──────────────▼───────────────┐      │
                 │ messaging (:4000, Socket.IO) │──────┘
                 │  message:send, room:sync     │
                 │  bot replies after 1–2 s     │
                 └──────────────────────────────┘
```

## Quick start (one command)

Requirements: Node 24 (see `.nvmrc`), pnpm 10.29.1, Docker.

```bash
pnpm stack:up
```

This creates `.env` with a random `AUTH_SECRET` and a fresh RS256 key pair when needed, then
builds and starts everything with Docker Compose:

- web on <http://localhost:3000>
- messaging on <http://localhost:4000> (`GET /healthz`)
- Postgres on `localhost:5432`, migrated and seeded automatically

Sign in with **alice** / **demo1234**. Alice also has chats with bob, carol and the bot, so you
can open two browsers, sign in as alice and bob, and watch messages, typing and new rooms arrive
live. Change the password with `SEED_PASSWORD`. To reset the demo data, remove the volume and
start again: `docker compose down -v && pnpm stack:up`.

## Local development (no Docker for the apps)

```bash
pnpm env:init                    # writes .env with AUTH_SECRET and RS256 keys
docker compose up -d postgres    # database only
pnpm db:migrate && pnpm db:seed  # schema + demo data
pnpm dev                         # web on :3000 and messaging on :4000
```

Useful scripts:

| Command               | What it does                                                       |
| --------------------- | ------------------------------------------------------------------ |
| `pnpm dev`            | web and messaging in watch mode                                    |
| `pnpm build`          | production build (Next.js)                                         |
| `pnpm lint`           | ESLint, zero warnings allowed                                      |
| `pnpm lint:fix`       | ESLint with automatic fixes                                        |
| `pnpm format`         | Prettier formatting                                                |
| `pnpm typecheck`      | `tsc --noEmit` for the workspace and the web app                   |
| `pnpm test`           | unit, component and API tests (needs the test database, see below) |
| `pnpm contracts:docs` | regenerate `docs/openapi.json` and `docs/socket-events.md`         |
| `pnpm gen:keys`       | print a new RS256 key pair to paste into `.env`                    |
| `pnpm stack:up`       | one-command full stack with Docker Compose                         |
| `pnpm db:generate`    | create a new Drizzle migration from `packages/db/src/schema.ts`    |

### Tests

```bash
docker compose --profile test up -d postgres-test
pnpm test
```

The DB and API suites use `DATABASE_URL_TEST` (default
`postgres://chat:chat@localhost:5433/chat_test`). Everything runs on Node 24.

The formatting, function shape, control-flow and batching rules are written down in
[`docs/coding-standards.md`](docs/coding-standards.md).

## Environment

Copy `.env.example` to `.env` (or let `pnpm env:init` do it). The same names are read by Docker
Compose.

| Variable                     | Used by        | Meaning                                                         |
| ---------------------------- | -------------- | --------------------------------------------------------------- |
| `DATABASE_URL`               | web, messaging | Postgres connection string                                      |
| `AUTH_SECRET`                | web            | NextAuth session encryption secret                              |
| `JWT_PRIVATE_KEY`, `JWT_KID` | web            | RS256 key that signs short-lived socket tokens                  |
| `JWT_PUBLIC_KEYS`            | messaging      | JSON `{ "<kid>": "<public PEM>" }`, up to two keys for rotation |
| `WEB_ORIGIN`, `NEXTAUTH_URL` | messaging, web | Allowed browser origin and public web URL                       |
| `NEXT_PUBLIC_TRANSPORT`      | web (build)    | `live` (default) or `mock` for a backend-free demo              |
| `NEXT_PUBLIC_MESSAGING_URL`  | web (build)    | Socket.IO URL, e.g. `ws://localhost:4000`                       |
| `SEND_LIMIT_PER_MINUTE`      | messaging      | Per-user send rate limit                                        |
| `SEED_PASSWORD`              | seed           | Password for alice, bob and carol                               |

### Frontend-only mode

`NEXT_PUBLIC_TRANSPORT=mock` runs the UI against an in-memory transport with four seeded chats,
a bot, simulated errors and an offline switch (Mock server controls at the bottom of the
sidebar). No database or messaging service is needed. This is the "pseudo-async layer" required
by the brief; `apps/web/src/transport/live.ts` is the real implementation behind the same
`Transport` interface.

## API

REST (Next.js route handlers, unified error body `{ error: { code, fields? } }`):

| Method | Path                       | Purpose                                     |
| ------ | -------------------------- | ------------------------------------------- |
| GET    | `/api/me`                  | current user                                |
| GET    | `/api/users`               | people I can start a chat with              |
| GET    | `/api/rooms`               | my rooms, newest activity first             |
| POST   | `/api/rooms`               | create a direct or group room               |
| GET    | `/api/rooms/:id/messages`  | history, `before` cursor + `limit` (max 50) |
| POST   | `/api/rooms/:id/read`      | mark read up to a timestamp                 |
| POST   | `/api/rooms/:id/favourite` | star / unstar for me                        |
| GET    | `/api/socket-token`        | short-lived RS256 token for Socket.IO       |

The full contract, including request/response schemas and the socket events, is generated from
the Zod definitions: [`docs/openapi.json`](docs/openapi.json) and
[`docs/socket-events.md`](docs/socket-events.md).

Socket events: `message:send`, `room:sync`, `typing` (client to server); `message:new`, `typing`,
`room:added`, `auth:expired` (server to client). Sends are idempotent per
`(senderId, clientMsgId)`.

## Data model

- `users` — login name, display name, optional password hash, bot flag.
- `rooms` — kind (`direct` / `group`), title, unique direct-pair key, `last_message_at`.
- `room_members` — membership, `is_favourite`, `last_read_at`.
- `messages` — text, sender, room, `created_at`; unique `(sender_id, client_msg_id)` and
  `(room_id, created_at)`.

Migrations live in `packages/db/drizzle` and are applied with `pnpm db:migrate`.

## Design decisions

- **React + Next.js App Router.** The brief allows Vue or React. Next gives file-based routing
  (`/chat/[id]`), server-rendered auth and REST endpoints in one deploy, while the chat itself is
  a client app with hooks and a store.
- **Zustand for state.** A separate store per concern (`rooms`, `messages`, `ui`, `connection`),
  selector subscriptions and `getState()` outside React (transports and hooks need it). No
  provider tree and no prop drilling; the chat list reads the store directly.
- **Tailwind CSS plus small hand-written primitives.** Tailwind is the styling/UI framework; the
  primitives (`Button`, `Input`, `Textarea`, `Avatar`, tabs, native `<dialog>`) are a few dozen
  lines and keep the bundle and the code small. Accessibility is explicit: labelled controls,
  `aria-current`, ARIA tabs with arrow-key navigation, a polite live log, 44 px targets, safe-area
  padding and a mobile-first one-pane layout.
- **TanStack Virtual for the message list.** Long conversations render only the visible rows;
  older pages load automatically near the top, and scroll position is anchored when history is
  prepended.
- **One contract package.** Zod schemas define REST bodies, socket payloads and error codes.
  The same schemas validate in the browser, in the Next routes and in the socket service; the
  OpenAPI and socket documents are generated from them, so they cannot drift.
- **Drizzle + Postgres with migrations.** Typed SQL with a small runtime, explicit migration
  files and a seed script. Rooms are sorted by the database; unread counts are computed in SQL.
- **Separate messaging service.** Socket.IO runs separately from Next so realtime traffic scales
  on its own. New rooms are announced through Postgres `LISTEN/NOTIFY`, so the web process and
  the socket process stay decoupled.
- **RS256 socket tokens.** The web app signs a 15-minute token in `/api/socket-token`; the
  messaging service verifies it with public keys only. The session cookie is not shared between
  services, keys can be rotated by `kid`, and an expired socket is told to reconnect with a fresh
  token.
- **Optimistic sending, idempotent retry.** A message shows immediately as pending, becomes sent
  on the server ack and can be retried on failure. A repeated `clientMsgId` returns the stored
  message, so a retry never duplicates.
- **Monotonic per-room timestamps.** `created_at` is advanced by at least 1 ms per send, making it
  a lossless cursor for pagination and reconnect catch-up.
- **Bot on the server.** In rooms that contain the bot user, a new message triggers a typing
  signal and a reply after 1–2 s. The browser-only mock transport mirrors this.
- **Mock and live transports behind one interface.** Components depend on `Transport`, not on
  `fetch` or Socket.IO, which is what makes the backend replaceable and the frontend runnable on
  its own.

## Assignment checklist

| Brief item                                            | Where                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------ |
| Sidebar with 3–5 chats, active highlight              | `components/sidebar`, `features/chat/room-sidebar.tsx`; seed |
| URL `/chat/:id` and router navigation                 | `app/(chat)/chat/[id]`, `proxy.ts`                           |
| Message list and send form                            | `components/message-list`, `components/composer`             |
| Chats and messages in a separate store                | `stores/rooms.ts`, `stores/messages.ts`                      |
| Modern React (function components + hooks)            | whole `apps/web`                                             |
| Separate components (sidebar, chat, message, input)   | `components/*`                                               |
| Empty-message validation                              | `packages/contracts/src/schemas.ts` + `composer.tsx`         |
| Replaceable async layer with loading and error states | `transport/` (`mock.ts`, `live.ts`), `StatusBanner`          |
| Bonus: create chats                                   | `components/create-chat-dialog`, `POST /api/rooms`           |
| Bonus: bot reply                                      | `apps/messaging/src/bot.ts`, `transport/mock.ts`             |
| Bonus: reusable custom hooks                          | `hooks/*`                                                    |
| Bonus: virtualised message list                       | `components/message-list` (TanStack Virtual)                 |
| Bonus: no prop drilling + dynamic tab panels          | Zustand stores + `components/chat-tabs`                      |
| Bonus: tests                                          | 242 unit / component / API tests                             |
| Bonus: TypeScript                                     | everywhere                                                   |
| Bonus: GitHub + CI                                    | `.github/workflows/ci.yml`                                   |
| Backend: real API for chats and messages              | `apps/web/src/app/api`, `packages/db/src/repositories`       |
| Backend: API contract (OpenAPI)                       | `packages/contracts/src/docs.ts` → `docs/openapi.json`       |
| Backend: server validation and unified errors         | `packages/contracts/src/error.ts`, `server/api.ts`           |
| Backend: database with migrations                     | `packages/db/drizzle`, Drizzle schema                        |
| Backend: realtime delivery                            | `apps/messaging` (Socket.IO)                                 |
| Backend: bot on the server                            | `apps/messaging/src/bot.ts`                                  |
| Backend: authentication, messages tied to users       | NextAuth + `sender_id`                                       |
| Backend: API tests                                    | `apps/web/src/app/api/*.api.test.ts`, `repositories.test.ts` |
| Backend: one-command full stack                       | `docker-compose.yml`, `pnpm stack:up`                        |

## What I did not do

- **Automated deployment.** CI runs lint, typecheck, tests and a production build, but no deploy
  job is wired up: the web app, the messaging service and Postgres need hosting secrets and a
  managed database, and I did not want to commit a workflow that cannot run without them. Running
  `pnpm stack:up` on any Docker host is the reproducible path.
- **A component library.** Tailwind plus small primitives was a deliberate trade-off (see above),
  not an omission of styling: the brief's UI-framework item is met by Tailwind.
- **Attachments, editing, deleting, search or read receipts UI beyond unread counts.** Out of
  scope for the brief.
- **Browser end-to-end tests.** Component and API tests cover behaviour; no Playwright suite.
- **Multi-instance messaging.** The rate limiter is in memory and there is no Redis adapter, so
  the messaging service is designed to run as one instance.
- **Registration and password management.** Users are fixed by the seed script.
- **Internationalisation.** The UI copy is English.
