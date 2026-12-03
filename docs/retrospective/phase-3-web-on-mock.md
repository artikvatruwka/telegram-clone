# Phase 3: the web app on a mock server

Goal: a working chat in the browser with no backend, built so the real backend can replace the mock later without touching components.

## The transport layer (`src/transport/`)
- **What:** `Transport` is one type with the calls the UI needs (list rooms, history, send, create room, mark read, typing, subscribe to events). `MockTransport` implements it in memory. `getTransport()` picks the implementation from `NEXT_PUBLIC_TRANSPORT` (`mock` is the default; `live` arrives in phase 6).
- **Why:** The assignment asks for a "server" layer that can be swapped for a real backend. Everything above this layer only knows the type.
- **How:** The mock waits 300 to 800 ms on every call, checks input with the same shared rules as the real server (`messageText`, `createRoomRequest`), throws the same `AppError` codes, dedupes by `clientMsgId`, numbers messages per room, and answers in the bot room after 1 to 2 seconds (with a typing signal first). Two switches simulate trouble: server errors (every call fails with `INTERNAL`) and offline (every call fails like a network error and the connection status changes). A button sends a fake incoming message so unread badges can be seen. Data lives in memory and resets on reload.

## Stores (`src/stores/`, Zustand)
- **What:** `rooms` (me, users, rooms, order, read marks), `messages` (per room, with optimistic items), `connection`, `ui` (drafts, typing).
- **Why:** The assignment wants a separate store, and decision D-13 says: queries fetch, the store holds the data, components read only the store.
- **How:** Messages are keyed by `clientMsgId`. A pending message and the same message arriving as `message:new` merge into one item, so there is never a duplicate. Sent messages sort by `seq`, unsent ones stay last. Read marks only move forward. Rooms sort by their last message time. Offline is shown when either the browser or the transport is offline.

## Hooks (`src/hooks/`, TanStack Query)
- **What:** `useBootstrap` (me, users, rooms), `useRoomMessages`, `useSendMessage` (send and retry), `useMarkRead`, `useCreateRoom`, `useTypingNames`/`useSendTyping`, `useTransportEvents`, `useErrorText`.
- **Why:** Query gives loading and error states for free; hooks keep components small and the logic reusable (assignment bonus 3).
- **How:** Each query function calls the transport and writes the result into the store; queries never refetch on their own (the live events keep the store current). Sending adds a pending item, calls the transport, then confirms it or marks it failed. Retry reuses the same `clientMsgId`, so a retry can never create a second message.

## Containers (`src/features/chat/`)
- **What:** `ChatApp` (shell and sidebar), `RoomSidebar` (list, new chat dialog), `ChatView` (header, messages, banners, composer), `MockControls`, `NextLink`.
- **Why:** The components from phase 2 take all text and data as props. These are the only files that connect them to stores, hooks and translations.
- **How:** The URL decides the open chat (`/chat/[id]`); the shell shows one pane on phones and two from `md`. `NextLink` plugs Next's `Link` into the sidebar.

## Translations (`messages/en/*.json`, next-intl)
- **What:** One JSON file per screen (`common`, `sidebar`, `chat`, `errors`). Keys are typed from the JSON files.
- **Why:** Decision D-15. Error bodies only carry a code, so the web app turns codes into text.
- **How:** No locale in the URL, one locale (`en`). `errors.json` has one entry per error code, plus `network` for failures that never reached the server. Plurals (unread count, typing) use ICU syntax.

## Next.js app (`src/app/`)
- **What:** Root layout (viewport with `viewport-fit=cover`, translations), the `(chat)` group layout (providers and shell), the home page (empty, the shell shows the list on phones and a hint on wide screens), `/chat/[id]`, and an error page that shows the error id.
- **How:** `@chat/contracts` is listed in `transpilePackages` because it ships TypeScript source. `agentRules: false` stops Next from generating an `AGENTS.md` file.

## Tests
- Mock transport (11), stores (10), view helpers (5), and 9 integration tests that render the real chat screen against the mock: history, unread cleared, send plus bot reply, failure plus retry, offline notice, empty message, drafts, not found, load error.

## Checked in Chrome (dev server, mock transport)
- Open a chat, URL changes, active row highlighted; send, pending then sent; bot reply arrives and the list preview updates; server errors give "Not sent", Retry works; offline notice appears and goes away; empty message is refused with a message; creating a chat (existing direct returns the same room, new one opens); incoming message moves its chat to the top with a badge.
- 375 px wide frame of the real app: `/` shows only the list, `/chat/...` shows only the chat with a back link, no horizontal overflow. axe (WCAG 2.2 AA plus best practices): 0 violations on `/` and `/chat/...` at 375 and 1280 px.

## Not in this phase
Loading older messages on scroll, virtual scrolling, All/Favourites tabs (phase 7); sign-in (phase 4); the real transport and `room:sync` after reconnect (phase 6); sending client errors to the server (phase 5).
