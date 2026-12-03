# Chat

Live demo: <https://web-production-60fb4b61.up.railway.app> — sign in as `alice` / `demo1234`.

## Services

| Service   | Path             | Port | Purpose                       |
| --------- | ---------------- | ---- | ----------------------------- |
| web       | `apps/web`       | 3000 | Next.js UI, REST API, auth    |
| messaging | `apps/messaging` | 4000 | Socket.IO realtime, bot       |
| migrate   | `packages/db`    | —    | migrations and seed (one-off) |
| Postgres  | —                | 5432 | database                      |

## Prerequisites

- Node 24 (`.nvmrc`)
- pnpm 10.29.1
- Docker and Docker Compose

## Environment

```bash
pnpm env:init
```

Creates `.env` from `.env.example` and fills `AUTH_SECRET`, `JWT_KID`, `JWT_PRIVATE_KEY` and
`JWT_PUBLIC_KEYS`.

| Variable                     | Used by                 | Value                            |
| ---------------------------- | ----------------------- | -------------------------------- |
| `DATABASE_URL`               | web, messaging, migrate | Postgres connection string       |
| `AUTH_SECRET`                | web                     | random secret for NextAuth       |
| `JWT_PRIVATE_KEY`, `JWT_KID` | web                     | RS256 key for socket tokens      |
| `JWT_PUBLIC_KEYS`            | messaging               | `{"<kid>":"<public PEM>"}`       |
| `NEXTAUTH_URL`               | web                     | public web URL                   |
| `WEB_ORIGIN`                 | messaging               | allowed browser origin           |
| `NEXT_PUBLIC_MESSAGING_URL`  | web (build)             | Socket.IO URL, e.g. `wss://host` |
| `NEXT_PUBLIC_TRANSPORT`      | web (build)             | `live`                           |
| `PORT`                       | messaging               | `4000`                           |
| `SEED_PASSWORD`              | seed                    | `demo1234` (default)             |

## Local development

```bash
docker compose up -d postgres
pnpm env:init
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

- web: <http://localhost:3000>
- messaging health: <http://localhost:4000/healthz>

## Docker Compose (full stack)

```bash
pnpm stack:up
```

- web: <http://localhost:3000>
- messaging health: <http://localhost:4000/healthz>
- Postgres: `localhost:5432`

Reset the database:

```bash
docker compose down -v
pnpm stack:up
```

## Tests

```bash
docker compose --profile test up -d postgres-test
pnpm install
pnpm test
```

Checks: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.

## Deploy to Railway

```bash
railway login
railway init --name telegram-clone
railway add --database postgres
railway add --service web
railway add --service messaging
railway add --service migrate
```

Set variables (replace the domains with the ones generated below):

```bash
railway variable set --service web \
  RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile \
  "DATABASE_URL=\${{Postgres.DATABASE_URL}}" \
  AUTH_SECRET=<from .env> \
  JWT_PRIVATE_KEY=<from .env> \
  JWT_KID=k1 \
  NEXTAUTH_URL=https://<web-domain> \
  NEXT_PUBLIC_TRANSPORT=live \
  NEXT_PUBLIC_MESSAGING_URL=wss://<messaging-domain>

railway variable set --service messaging \
  RAILWAY_DOCKERFILE_PATH=apps/messaging/Dockerfile \
  "DATABASE_URL=\${{Postgres.DATABASE_URL}}" \
  JWT_PUBLIC_KEYS='<from .env>' \
  WEB_ORIGIN=https://<web-domain> \
  PORT=4000

railway variable set --service migrate \
  RAILWAY_DOCKERFILE_PATH=apps/messaging/Dockerfile \
  "DATABASE_URL=\${{Postgres.DATABASE_URL}}"
```

Set the migrate service start command to
`sh -lc 'pnpm --dir /app --filter @chat/db migrate && pnpm --dir /app --filter @chat/db seed'`
and its restart policy to `Never`.

Generate domains:

```bash
railway domain --service web --port 3000
railway domain --service messaging --port 4000
```

Set the target port of both generated domains in the service settings (web `3000`, messaging
`4000`) — otherwise the edge returns 502.

Deploy:

```bash
railway up --service migrate --ci
railway up --service messaging --ci
railway up --service web --ci
```

CI runs in `.github/workflows/ci.yml`. `.github/workflows/deploy.yml` deploys the three services on
every green `main` build; it needs the `RAILWAY_TOKEN` repository secret (a Railway project token)
and skips with a notice when the secret is not set.
