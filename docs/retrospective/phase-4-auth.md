# Phase 4: sign-in and the socket token

Goal: only signed-in users reach the chat, and a signed-in user can get a short-lived token that the messaging service (phase 5) will accept.

## Auth.js (`apps/web/src/auth/`, package `next-auth` 4.24.15)
- **What:** Credentials provider (username and password), JWT session in an httpOnly cookie, 7 days (both the session and the JWT lifetime are set, because v4 defaults the JWT to 30 days).
- **Why:** Decisions D-01 and D-12: Auth.js without a database adapter, seeded users, so a reviewer can sign in at once. I first used v5, but it is still published as a beta (`5.0.0-beta.x`) after years, so on the user's request the project uses v4, the stable line. v4 supports Next 16.
- **How:** One options object in `options.ts`; `auth()` wraps `getServerSession`. The session carries the user id (`sub`) and the username. Errors thrown in `authorize` become the `error` string the browser gets, so only two short codes are thrown (`rate_limited`, `internal`); a database failure is logged on the server and the browser only sees `internal`.
- **Differences from v5 that shaped the code:** v4 has no server-side `signIn`/`signOut`, so the login form calls `signIn` from `next-auth/react` (client side, no redirect, then the router moves to `/`), and the sign-out button calls `signOut`. `proxy.ts` reads the cookie with `getToken` instead of using a wrapper. v4 needs `NEXTAUTH_URL` in production to pick the cookie name and callback URLs.

## Checking a login (`verify-login.ts`, `login-limit.ts`)
- **What:** `verifyLogin` takes the input and a "find user" function and returns the user or nothing. A small limiter blocks 5 failed tries per minute for one address and username.
- **Why:** The check is a plain function, so it is tested without a database. The limiter lives inside the provider (not in the form) because the Auth.js endpoint can be called directly, which would skip a limit in the form.
- **How:**
  - Input is validated first (password at most 200 characters, so nobody can make the server hash a huge string).
  - The username is lower-cased.
  - An unknown user or the bot (no password) is compared against a throwaway hash, so the time taken does not reveal which usernames exist.
  - Passwords use the scrypt check from the `db` package.
  - Behind a proxy the client address is the last `x-forwarded-for` entry, because the first one can be faked.
- **Known limit:** the limiter is in memory, so it resets on restart and is per instance. Fine for one instance; it is listed in the README "scaling" notes.

## Proxy and pages (`proxy.ts`, `app/(auth)/login`, `app/(chat)/layout.tsx`)
- **What:** Next 16 renamed `middleware` to `proxy`; `proxy.ts` sends visitors without a session to `/login` and signed-in visitors away from it. The chat layout checks the session again.
- **Why:** The proxy is the first gate. The layout check is a second one, so protection does not depend on the proxy alone. API routes are skipped by the proxy and check the session themselves, so they answer with a JSON error, not a redirect. The proxy does not pass a "return to" address, so there is no open redirect to guard.
- **How:** The login page is a presentational `LoginForm` (Storybook and tests, like the other components) wrapped by a small client container that signs in and maps the result (`toLoginError`, tested) to text from `messages/en/login.json`. Errors: wrong password, too many tries (uses the `RATE_LIMITED` wording), server problem, empty fields. The sign-out button is in the sidebar header.

## Socket token (`packages/contracts/src/token.ts`, `app/api/socket-token`)
- **What:** `GET /api/socket-token` returns an RS256 JWT with `kid`, `sub` = user id, audience `messaging`, issuer `web`, valid 15 minutes. Signing and verifying both live in `@chat/contracts/token`.
- **Why:** Decision D-03. The session cookie belongs to the web app; the messaging service is on another host, so it needs a token it can check with a public key alone. Putting `verifySocketToken` in the shared package means phase 5 reuses the exact code that the tests cover. It is a separate import path, so the browser bundle does not include `jose`.
- **How:** Verification accepts only RS256 (so an HS256 token signed with the public key is refused), checks audience, issuer, expiry and that `sub` is a uuid, picks the key by `kid` (so two keys can be live during a rotation) and always fails with `UNAUTHENTICATED`, never with details. `pnpm gen:keys` prints a new key pair for `.env`.

## API helpers (`apps/web/src/server/`)
- **What:** `withApiHandler` wraps route handlers: it reads or makes the trace id, runs the handler inside the logging context, adds `x-trace-id` to the response, and turns any error into the standard error body. `requireUserId` reads the session or throws `UNAUTHENTICATED`.
- **Why:** Decisions D-06 and D-10b. Phase 5 routes reuse these, so they are built now. Unexpected errors are logged with the stack, and the client only gets a generic `INTERNAL` plus the trace id.

## Other changes
- `next.config.ts` loads the root `.env` (Next only reads the app folder by default) and transpiles the workspace packages it imports.
- `.env.example` now says `NEXT_PUBLIC_TRANSPORT=mock` until the live transport exists (phase 6).
- `NEXTAUTH_URL` is a new variable (`.env.example`).
- Packages added (all on the allowed list): `next-auth` 4.24.15 (web), `jose` (contracts), `zod` (web, direct use), and the workspace packages `@chat/db` and `@chat/logger` for web.

## Tests and checks
- Contracts: 9 token tests (round trip, expiry, escaped newlines in `.env`, key rotation, wrong key under the same `kid`, tampering, wrong audience/issuer/subject, algorithm confusion and unsigned tokens, junk).
- Web: login verification (4), limiter (2), login error mapping (2), API wrapper (4), socket-token route (3), login form (4).
- In Chrome with the dev server and the seeded database: `/` and `/chat/...` redirect to the login page; a wrong password shows the error and keeps the username; the demo login opens the chat; the session survives a reload (checked again with curl: 7-day expiry, httpOnly cookie); `/api/socket-token` returns a token with the right header and claims (RS256, `kid`, audience, 15 minutes) for the real user id and 401 when signed out; sign out returns to the login page; six wrong tries sent straight to the Auth.js endpoint get `rate_limited`. axe: 0 violations at 375 and 1280 px; all controls 44 px high.

## Things to know
- Sign-in needs the database even with the mock transport. With the mock, the chat data is still the mock's own (it always acts as "alice"), whoever signs in. Phase 6 replaces that with the real user.
- On Railway set `NEXTAUTH_URL` to the public https address of the web service.
