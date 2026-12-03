# Phase 1 — contracts, db, logger

Goal: the shared foundation. One place for the API shapes, one place for data access, one logger.
Dependency direction: `contracts` ← `db`; `logger` stands alone. `contracts` never imports `db`.

## Decisions made while building

- **Packages export TypeScript source** (`"exports": "./src/index.ts"`), with no build step. Next.js (via `transpilePackages`) and `tsx` read it directly, so there is no `dist` to keep in sync. 
- **Type packages were approved by the user:** `@types/node` 24.19.4 now; `@types/react` and `@types/react-dom` are approved for phase 2. They contain only type declarations. They were not on the original dependency list; the user said yes when asked.
- **Test database** is a second Postgres (`postgres-test`, port 5433, data in memory), started with `docker compose --profile test up -d postgres-test`. Env var `DATABASE_URL_TEST` overrides the default.

## Dependencies added

| Package | Version | What for | Why this one |
| --- | --- | --- | --- |
| `zod` | 4.6.7 | Validation and types for every API shape | D-16. One schema gives the runtime check and the TypeScript type |
| `@asteasolutions/zod-to-openapi` | 9.1.0 | Builds `docs/openapi.json` from the same zod schemas | D-05. The doc cannot drift from the code |
| `drizzle-orm` | 0.45.4 | Typed SQL queries | D-16. Plain SQL feel, no hidden magic, good Postgres support |
| `drizzle-kit` | 0.31.11 | Generates SQL migrations from the schema | D-16, assignment item C5 |
| `drizzle-zod` | 0.8.3 | Insert schemas from table definitions | Validates rows before insert; stays inside `db` |
| `postgres` | 4.2.0 | The Postgres driver (postgres.js) | D-16. Small, fast, works with Drizzle |
| `pino` | 10.4.0 | Structured JSON logs | D-10b |
| `vitest` | 5.1.2 | Unit and integration tests | D-16 |
| `tsx` | 4.23.15 | Runs TypeScript scripts (migrate, seed, docs) | Allowed list; no compile step needed |
| `@types/node` | 24.19.4 | Types for Node built-ins | Approved by the user, see above |

### zod 4 compatibility check (D-16) — passed
`drizzle-zod`, `zod-to-openapi` and Drizzle all ran against zod 4.6.7: schemas generated, the OpenAPI document built, tests passed. No decision had to change. Auth.js v5 is checked in phase 4.

## packages/contracts

### Error format (`error.ts`)
- **What:** `ErrorCode` (VALIDATION, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, RATE_LIMITED, INTERNAL), the `{ error: { code, fields?, requestId } }` body, `AppError`, `zodFields`, `toApiError`, and the HTTP status for each code.
- **Why:** D-06. One format for REST and sockets. The body has no message text, only the code; the web app decodes the code into its own text. Nothing from the server can leak through prose, and `INTERNAL` carries no detail at all. `requestId` is the trace id, so a user can quote it.
- **How:** Code throws `AppError(code, fields?)`. At the edge, `toApiError` makes the body; any other error becomes `INTERNAL`. `zodFields` turns zod issues into short codes such as `required`, `too_long`. Tested, including that a secret in an error message never reaches the body. (Changed after the first version: the body used to include a fixed `message` string; the user asked for code only.)

### Message text rule (`text.ts`)
- **What:** `messageText`: Unicode NFC, remove control characters (tab and newline kept), trim, 1 to 4000 characters.
- **Why:** D-08 and assignment item A5. The same rule runs in the browser and on the server. HTML is not stripped because that would damage normal text; messages are always rendered as text.
- **How:** A zod transform followed by a length check. A first loose length limit stops huge input from costing time in the cleaning step.

### Entities, REST and socket schemas (`entities.ts`, `rest.ts`, `socket.ts`)
- **What:** DTOs (`User`, `Room`, `Member`, `Message`), request and response schemas for the REST routes, and typed `ClientToServerEvents` and `ServerToClientEvents` for Socket.IO, with an `Ack` result type.
- **Why:** Assignment items C2 and C3. Client and server import the same types, so a change in one place breaks the other at compile time, not in production. All ids in DTOs are public uuids. Per-room `seq` orders messages and drives sync after a reconnect.
- **How:** History uses a `before` seq cursor with a limit up to 50. The `message:send` ack returns `{ clientMsgId, id, seq, createdAt }`.

### OpenAPI and socket docs (`openapi.ts`, `socket-docs.ts`, `scripts/gen-docs.ts`)
- **What:** `pnpm contracts:docs` writes `docs/openapi.json` (OpenAPI 3.1, six paths) and `docs/socket-events.md`.
- **Why:** D-05. OpenAPI cannot describe socket events, so those get their own generated file, made from the same schemas using zod's own JSON Schema export. CI will fail if the generated files differ from the committed ones.
- **How:** Output is deterministic (tested), so a diff means a real change. The OpenAPI part is a separate import (`@chat/contracts/openapi`) so the browser bundle does not include it.

## packages/db

### Schema and migration (`schema.ts`, `drizzle/0000_init.sql`)
- **What:** Tables `users`, `rooms`, `room_members`, `messages` as in plan section 5.2.
- **Why:** Assignment items C2 and C5. Serial ids stay internal and public ids use Postgres 18's `uuidv7()`, so ids cannot be guessed and no uuid library is needed. A unique index on `(room_id, seq)` and one on `(sender_id, client_msg_id)` make ordering and retry safety a database rule, not just code. A partial unique index on `direct_pair_key` allows only one direct room per pair.
- **How:** `pnpm db:generate` writes SQL (first file named `init`), `pnpm db:migrate` applies it. The migration folder is excluded from Prettier so generated files stay as generated.

### Repositories (`src/repositories/`)
- **What:** `usersRepo`, `roomsRepo`, `membersRepo`, `messagesRepo`. Each function takes the database or a transaction as its first argument.
- **Why:** The access rules live here once, so the Next.js REST routes and the messaging service cannot disagree. `membersRepo.getMembership` and `canSend` answer "may this user do this". The functions return contracts DTOs with public ids only.
- **How:**
  - `messagesRepo.send` locks the room row, checks for a repeat of the same `clientMsgId`, adds one to the room's `last_seq`, and inserts. Seq has no gaps, and a retry returns the stored message and does not insert a second one. Reusing an id in another room gives `CONFLICT`.
  - `roomsRepo.ensureDirectRoom` is safe when called at the same time from several places; only one room is created.
  - `roomsRepo.createRoom` follows D-14b: one member gives a direct room (the existing one if there is one), two or more give a group with the creator as admin.
  - `membersRepo.markRead` never moves backwards and never goes past the last seq.

### Insert schemas (`zod.ts`)
- **What:** drizzle-zod schemas for users, rooms and messages with extra rules (username pattern, text length).
- **Why:** The plan says these stay in `db`. They check data just before it is inserted.

### Password hashing (`password.ts`)
- **What:** `hashPassword` and `verifyPassword` using `scrypt` from `node:crypto`, stored as `scrypt$N$r$p$salt$hash`.
- **Why:** D-12. No extra dependency. Both the seed and, in phase 4, the sign-in use it. The comparison is constant-time.

### Seed (`scripts/seed.ts`, `scripts/seed-data.ts`)
- **What:** 4 users (`alice`, `bob`, `carol`, `dave`), a bot user, all 6 direct pairs with 5 to 12 scripted messages, 2 groups (3 and 4 members), and one Bot room per user. Passwords come from `SEED_PASSWORD` (demo value `demo1234` in `.env.example`).
- **Why:** D-07b. A reviewer can log in and see a full app immediately.
- **How:** Safe to run twice. Message ids are derived from a fixed key, so the second run finds the same messages and skips them. Timestamps are fixed. Some rooms have unread messages so the badges show up. Running it again also fixes a changed `SEED_PASSWORD`. Verified: two runs in a row, 5 users, 12 rooms, 74 messages both times.
- Scripts live in `scripts/` because the lint rules allow `console` there.

### Tests (`repositories.test.ts`, `password.test.ts`)
- **What:** 20 tests against a real Postgres: direct-room idempotency under concurrency, gap-free seq with 25 parallel sends, one stored message for 6 parallel repeats, history paging, sync after a gap, membership, read state, room list order.
- **Why:** The hard parts here are about concurrency and the database, so mocks would prove nothing.
- **Bug found by the first seed run:** unread counts for human rooms were missing because the seed first marked everything read, and read state cannot go backwards. Fixed by setting each user's final read position once.

## packages/logger

### Logger and redaction (`logger.ts`)
- **What:** `createLogger({ service })` returns a pino logger with JSON output, the service name on every line, and secrets replaced by `[redacted]` (`authorization`, `cookie`, `password`, `token`, `passwordHash`, at three nesting levels).
- **Why:** D-10b. Logs must be useful without leaking credentials.
- **How:** Tested with a capturing stream.

### Trace context (`trace.ts`)
- **What:** `resolveTraceId` (keep a client UUID, otherwise make one), `runWithContext`, `updateContext`, `contextLogger`, built on `AsyncLocalStorage`.
- **Why:** D-10b. Every log line inside a request or socket event carries `traceId`, `userId`, `event`, `roomId`. The same `traceId` is the `requestId` the user sees, so a reported "Error ID" leads straight to the log lines and stack trace.
- **How:** Tested across `await` and with two parallel scopes. The route wrapper and socket wrapper that use it come in phase 5.

## Problems met and how they were fixed
1. **Unread counts missing in the first seed** (see Seed above).
2. **Lint failed on `console` in `migrate.ts` and `seed.ts`.** Moved them to `scripts/`, where console output is allowed.
3. **Lint failed on `T[]` for object types.** Changed to `Array<T>` as the rule requires.
