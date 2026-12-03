# Phase 7: bonus UI

Goal: the features that make the app feel like a chat client: long conversations that stay fast, older messages on demand, favourites, and the list details. Create chat, unread badges and previews were already built in phases 2 and 3; this phase adds the rest and checks all of it against the real backend.

## Virtual scroll (`MessageList`, package `@tanstack/react-virtual` 3.14.31)
- **What:** Only the rows near the viewport are in the DOM. A 1000-message room keeps about 16 to 24 `<li>` elements.
- **Why:** Plan item D-07a. Rendering every message makes scrolling and updates slow as a room grows.
- **How:**
  - Rows have unknown height, so each row is measured after it renders (`measureElement`); 72 px is only the first guess. Each row has `aria-setsize` and `aria-posinset`, so a screen reader still knows the full size of the list.
  - Row keys are the message keys, so a pending message keeps its row when the server confirms it.
  - The list starts at the bottom. A new message scrolls to the bottom only if the reader was already near the bottom (within 120 px) or wrote it. Someone reading old messages is not pulled away.
  - The library is on the React Compiler's "incompatible" list, so the one hook line has a lint disable comment.

## Load older on scroll up
- **What:** When the scroll position is within 400 px of the top, the list asks for the next 30 older messages (`GET /api/rooms/:id/messages?before=<oldest seq>`). It shows "Loading older messages…", and a retry button if the request fails.
- **Why:** The server already paged by `seq`. Using the oldest loaded `seq` as the cursor means no gaps and no repeats, even with live messages arriving.
- **How:**
  - After older messages are added at the top, the list scrolls so the message that was first stays in place. No jump.
  - The trigger is the real scroll position, not "the first row is visible". The first version used the second and loaded an extra page at start-up, before the first scroll to the bottom had happened. It was found in the browser test and fixed there.
  - If all messages fit in the viewport and there are older ones, it loads without a scroll (otherwise the user could not scroll to ask).
  - The hook (`use-load-older.ts`) ignores a new request while one is running.

## Favourites
- **What:** A star in the chat header. The sidebar has two tabs, All and Favourites. Each user has their own flag per room (the `is_favourite` column on the membership row, which existed since phase 1).
- **Why:** The assignment asks for a tabs component with shared data and tab-to-component mapping.
- **How:**
  - New route `POST /api/rooms/:id/favourite` with `{ isFavourite }` (204; `FORBIDDEN` for non-members; in the OpenAPI file).
  - The star updates the store at once (optimistic) and puts the old value back if the request fails.
  - `ChatTabs` keeps a map from tab id to component (`all` and `favourites`). Both panels read the lists from one context in `room-sidebar.tsx`, so nothing is passed down by props. Each tab has its own empty text.

## Already in place (checked again)
- Create chat dialog: native `<dialog>`, one person makes a direct chat (an existing one is reused), several make a group.
- Unread badge and last-message preview per room, with "You:" and sender names in groups.

## Tests
- **MessageList (+4):** 1000 messages render under 40 rows with the right `aria-setsize`; load-older is requested when content is short, and not when there is nothing older, a load is running or the last try failed; loading line and retry button. Test helper `test/virtual.ts` fakes element sizes, because jsdom has no layout.
- **ChatView (+2):** with the mock transport, 40 extra messages are all reachable by scrolling to the top (pages of 30, `hasMore` ends false); the star toggles, and it goes back when the server fails.
- **RoomSidebar (+3):** tabs, favourites filter (and All keeps every room), badges and previews.
- **Store (+1)**, **REST (+2)** for the favourite route, **report-error (+2)** (see below).

## Checked live (Chrome, real services)
A script created a 1000-message group in the database. In the browser: the room opened at message 1000 with 30 loaded and 16 rows in the DOM. Scrolling to the top 14 times grew the loaded count from 60 to 450 with about 24 rows in the DOM each time, and the scroll position stayed near the same place after each page. The star filled and the room showed under Favourites. The test room was deleted afterwards.

## Fix from the automated security review (phase 6 code)
`report-error.ts` sent the full page address and the stack to `/api/client-log`; addresses can carry query strings with tokens. Now the page is sent without query and fragment, and `scrubUrls` removes query strings and fragments from URLs in the message and stack, in the browser and again on the server before logging.

## Not done / for later
- No search, no deleting or leaving chats, no editing messages (outside the assignment).
- Favourite changes are not pushed to other tabs of the same user (they appear after a reload).
