# Refactor 1 — simplification after phase 1 review

Done on the user's request, before any app code was written. Where this file and an older retrospective file disagree, this file is right.

## What changed, and why

### 1. UUID primary keys, one function to create rooms (`db`)
- **What:** Every table now has a `uuid` primary key with `uuidv7()` as default. The serial id plus `public_id` pair is gone. Room creation is one function, `roomsRepo.createRoom(db, creatorId, memberIds, title?)`. It replaces `ensureDirectRoom`, `createGroup` and the old `createRoom`.
- **Why:** Two ids per row meant joins in almost every query just to swap one for the other, plus mapper code and a workaround column. A uuidv7 key is as hard to guess as the old public id, so nothing extra is exposed. This changes plan section 5.2 and hole 9 (serial keys stay internal).
- **How:** `createRoom` takes the other members. With one other member it makes a direct room; the unique index on `direct_pair_key` (sorted pair of user ids) makes a parallel second call return the existing room. With two or more it makes a group. Tests cover both, including 8 parallel direct-room creates giving one room.

### 2. `drizzle-zod` stays, but the database owns its limits (`db`)
- **What:** The insert schemas now sit in `schema.ts`. The text limit there is the database's own constant. `db` no longer imports a value from `contracts`.
- **Why:** The contracts are DTOs for the API. They should not decide what a table column allows. The API may accept less than the table holds, never more.
- **How:** `contracts` still has no dependency on `db`; `db` still depends on `contracts` only for DTO types and `AppError`.

### 3. One definition per socket event, one route table (`contracts`)
- **What:** `events.ts` holds each event once (description, payload, ack). The TypeScript event maps and `docs/socket-events.md` are derived from it. `docs.ts` builds OpenAPI from a list of routes, each with its success responses and its error codes.
- **Why:** Before, an event was written three times (schema, type map, docs list), and every path repeated its error responses.
- **How:** A type-level test checks that the derived types work. The generated docs changed only where the structure changed.

### 4. No roles; membership is the only access rule (`db`, `contracts`)
- **What:** The `member_role` enum, role columns and the readonly check are removed. A user is either a member of a room or not. `messagesRepo.send`, `listHistory` and `listAfter` check membership themselves and throw `FORBIDDEN`.
- **Why:** Roles are out of scope (amends D-14c). Putting the check inside the repository means the messaging handlers have less to do, and the Next.js routes cannot forget it.
- **How:** The creator of a group is stored in `rooms.created_by`. `Room.members` is now a plain list of users.

### 5. Logger stays a separate package
No change.

### 6. No `config` package; fewer files per module
- **What:** `packages/config` is gone. At the repo root: `eslint.config.mjs`, `prettier.config.mjs`, `tsconfig.base.json` and `tsconfig.json`. `pnpm lint` and `pnpm typecheck` run once at the root for all packages. `eslint`, `typescript`, `vitest`, `@types/node`, `eslint-config-next`, `next` and `eslint-plugin-jsx-a11y` are root dev dependencies.
- **Why:** Each package had its own `tsconfig.json`, `eslint.config.mjs` and `vitest.config.ts` that said the same thing.
- **How:** `contracts` and `logger` now have only `package.json` and source. `db` keeps `drizzle.config.ts` and `vitest.config.ts` because they do something different (migration folder, test database setup). Files were also merged: contracts `schemas.ts` (text, entities, REST), `docs.ts` (OpenAPI and socket docs); db repositories are `users`, `rooms`, `messages` (members moved into rooms), and test helpers are one file.

## Result
- Same behaviour, fewer files: contracts has 5 source files (was 9), db has 4 repository and mapper files (was 6).
- Seed gives the same counts after the change: 5 users, 12 rooms, 27 members, 74 messages, and a second run changes nothing.
- 14 contract, 19 db and 5 logger tests pass; lint, typecheck and format are clean.
- Migration `0000_init.sql` was regenerated, since nothing is deployed yet.
