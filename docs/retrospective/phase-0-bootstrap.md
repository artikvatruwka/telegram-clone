# Phase 0 — Bootstrap

Goal: an empty but strict monorepo that lints, type-checks and has a database, before any app code.

## Tooling on the machine

### Node 24
- **What:** Root `package.json` has `engines.node >= 24`. The Docker images (later phases) use `node:24-alpine`.
- **Why:** D-16 asks for Node 24 LTS. Docker is the source of truth for the runtime, so there is no version manager file in the repo. (A `mise.toml` was added first and then removed to keep the repo simple.)
- **How:** For local commands outside Docker, use any Node 24 install.

### pnpm 10.29.1 via corepack
- **What:** `"packageManager": "pnpm@10.29.1"` in the root `package.json`.
- **Why:** D-10a picks pnpm workspaces. The `packageManager` field makes every machine and CI use the same pnpm.
- **How:** `corepack enable` then `corepack prepare pnpm@10.29.1 --activate`. Corepack ships with Node 24.

### OrbStack / Docker
- **What:** The local Docker runtime. It was installed but stopped.
- **Why:** Phase 0 check needs Postgres in a container, and later phases need it for tests and `docker compose up`.
- **How:** `orbctl start`.

## Monorepo

### pnpm workspaces (`pnpm-workspace.yaml`)
- **What:** Declares `apps/*` and `packages/*` as workspace packages.
- **Why:** D-10a. One repo, shared code (contracts, db, ui, logger) without publishing packages. Dependencies between packages use `workspace:*`.
- **How:** Check with `pnpm install`. The lock file `pnpm-lock.yaml` is committed.

### Task running: plain pnpm scripts (Turborepo removed)
- **What:** Root scripts only: `build`, `test` and `dev` run `pnpm -r` (all workspace packages, in dependency order, skipping packages without that script). `lint` and `typecheck` run once at the root.
- **Why:** Turborepo was added first (D-10a) and removed on the user's request to simplify. With four small packages that export TypeScript source and have no build step, its caching and task graph gave nothing, and it was one more tool, config file and dependency.
- **How:** `pnpm test`, `pnpm build`, `pnpm dev`. For one package: `pnpm --filter <name> <script>`. For Docker builds in phase 8 use `pnpm deploy` per app, not `turbo prune`.

### Root `package.json`
- **What:** Private root package with scripts (`build`, `dev`, `lint`, `typecheck`, `test`, `format`, `format:check`) and dev dependencies `typescript`, `tsx`, `prettier` and the lint and test tools.
- **Why:** One entry point for every task. `tsx` is needed later to run TypeScript scripts (migrations, seed, key generation, docs generator, dev server for messaging).
- **How:** `pnpm lint`, `pnpm typecheck`, `pnpm format:check`.

### `typescript` 5.9.3
- **What:** The compiler used for type checks.
- **Why:** Strict typing is a graded bonus item. I chose 5.9 and not the newest 7.x because the typescript-eslint and Next tooling in this stack are built against 5.x.
- **How:** Each package has a `typecheck` script running `tsc --noEmit`.

## `packages/config` — shared configuration

### `tsconfig.base.json`
- **What:** Strict base config that every package extends.
- **Why:** One place for compiler rules. Includes `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`.
- **How:** Packages use `"extends": "@chat/config/tsconfig.base.json"`.

### ESLint flat config (`eslint.config.mjs`)
- **What:** Shared lint rules. Dependencies: `eslint` 9.39.5, `eslint-config-next` 16.4.6, `eslint-plugin-jsx-a11y` 6.10.2, and `next` 16.4.6.
- **Why:** D-10a (ESLint with the Next preset) and D-09 (accessibility is a graded item). I use ESLint 9 and not 10 because `eslint-plugin-jsx-a11y` only supports up to 9. `next` is installed here only because `eslint-config-next` loads a parser from it and fails without it. It is on the allowed dependency list.
- **How:** Layers, in order:
  1. Next preset (React, hooks, import, TypeScript).
  2. Full `jsx-a11y` recommended rule set. The Next preset already registers that plugin, so only the rules are added; registering it twice crashes ESLint.
  3. Hardening (see below).
  Checked with a deliberately bad probe file that produced errors from each group.

Hardening rules and their reasons:

| Group           | Rules                                                                                              | Reason                                                  |
| --------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| XSS             | `react/no-danger`, `jsx-no-target-blank`, `jsx-no-script-url`, `no-eval`, `no-implied-eval`        | D-08: messages are rendered as text, never as HTML      |
| Async safety    | `no-floating-promises`, `no-misused-promises`, `await-thenable`, `only-throw-error` (type-aware)   | Unhandled promises are the usual cause of silent bugs   |
| Typing          | `no-explicit-any`, `no-non-null-assertion`, `consistent-type-imports`, `switch-exhaustiveness-check` | Strict types; new error codes or events must be handled |
| Bug-prone JS    | `eqeqeq`, `no-var`, `prefer-const`, `no-nested-ternary`, `no-param-reassign`, `curly`              | Common mistakes and unclear code                        |
| Logging         | `no-console` (only `warn` and `error` allowed)                                                     | D-10b: use the pino logger, so logs carry a trace id    |
| House style     | no `enum` (use literal unions), `type` over `interface`, function declarations for components     | One style, easier review                                |
| Hygiene         | `reportUnusedDisableDirectives: error`, `--max-warnings=0`                                         | Warnings that do not fail the build are ignored         |

Tests, stories and config files are allowed `!` and `console`. Scripts may use `console`.

### Prettier (`prettier.config.mjs`, `prettier` 3.10.1)
- **What:** Shared formatting: 100 columns, double quotes, trailing commas, always-parenthesised arrow functions, LF line endings.
- **Why:** D-10a. Formatting arguments disappear from reviews.
- **How:** The root `prettier.config.mjs` re-exports it. `pnpm format` writes, `pnpm format:check` verifies (used in CI later). `.prettierignore` skips build output, the lock file, `.plans` and `docs`.

### `src/index.ts`
- **What:** A one-line marker module.
- **Why:** Gives `typecheck` something to check in a config-only package.

## Repository hygiene

### `.gitignore`
- **What:** Ignores dependencies, build output, caches, test output, logs, editor and OS files, and local data.
- **Why:** The task rule says never commit secrets. So `.env*` (except `.env.example`), `*.pem`, `*.key`, `*.crt`, `*.p12` and `.railway/` are blocked.
- **How:** Also note a rule outside the repo (the user's global git ignore) hides `.plans/`; those planning files are not part of this repository.

### `.gitattributes` and `.editorconfig`
- **What:** Force LF line endings and set indentation, charset and final newline.
- **Why:** Mixed line endings create noisy diffs and break checks that compare generated files (the OpenAPI doc check in CI).
- **How:** Editors read `.editorconfig` automatically; git reads `.gitattributes`.

## Environment files

### `.env.example` (root, `apps/web`, `apps/messaging`)
- **What:** Templates listing every variable from plan section 7: database, `AUTH_SECRET`, RS256 key pair (`JWT_PRIVATE_KEY`, `JWT_KID`, `JWT_PUBLIC_KEYS`), `WEB_ORIGIN`, rate limits, public build args, seed settings, `LOG_LEVEL`.
- **Why:** Anyone can see what to configure without seeing real secrets. The same names are used on Railway later.
- **How:** `cp .env.example .env` and fill the empty values. Real `.env` files are git-ignored. `NEXT_PUBLIC_*` values are baked in at build time.

## Database

### `docker-compose.yml`
- **What:** Service `postgres` (image `postgres:18-alpine`, healthcheck with `pg_isready`, named volume `pgdata`). Service `postgres-test` (profile `test`, port 5433, data in memory with `tmpfs`) for API tests.
- **Why:** D-16 picks Postgres 18 because it has a native `uuidv7()`, so no UUID library is needed. Tests run against a real database, not a mock, and the separate test database is thrown away each run. Later phases add `migrate`, `web` and `messaging` services to make `docker compose up` the one-command start.
- **How:** `docker compose up -d --wait postgres`. Verified: container healthy, Postgres 18.7, and `select uuidv7()` returns a value. The Postgres 18 image keeps data under `/var/lib/postgresql`, not `/var/lib/postgresql/data` as older images did, so the volume is mounted there.

## Pre-phase-1 compatibility check (D-16)

- **What:** A check that `drizzle-zod`, Auth.js v5 and `zod-to-openapi` work with zod 4.
- **Why:** D-16 requires it before phase 1; if it failed, a decision would have to be reopened.
- **How:** Phase 0 compared package metadata only: `drizzle-zod` 0.8.3 accepts zod 3.25 or 4; `zod-to-openapi` 9.1.0 requires zod 4; Auth.js `next-auth@5.0.0-beta.32` (only published as a beta) supports Next 14 to 16 and has no zod requirement. The real working test happens in phase 1, when these libraries are first imported.

## Problems met and how they were fixed

1. **ESLint crashed: cannot find `next/dist/compiled/babel/eslint-parser`.** `eslint-config-next` needs `next` installed. Added `next` as a dev dependency of the config package.
2. **ESLint crashed: cannot redefine plugin `jsx-a11y`.** The Next preset had already registered it. Used only the rules from the plugin's recommended config.
3. **Warnings about anonymous default exports** in the config files. Fixed by assigning to a variable first, since warnings now fail the lint run.
