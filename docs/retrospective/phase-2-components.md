# Phase 2 — components, design tokens, Storybook

Goal: the chat UI pieces, built and checked on their own before any page or data exists. They live in `apps/web` (the separate `ui` package was dropped, see `refactor-1-simplification.md` and the plan amendment).

## Dependencies added to `apps/web`

| Package | Version | What for | Why |
| --- | --- | --- | --- |
| `react`, `react-dom` | 19.3.1 | UI | Assignment: function components and hooks |
| `tailwindcss` | 4.3.5 | Styling | D-16. Tokens as CSS variables, no CSS files per component |
| `@tailwindcss/vite` | 4.3.5 | Tailwind inside Storybook (Vite) | Tailwind v4 needs its own plugin. Approved by the user |
| `@tailwindcss/postcss` | 4.3.5 | Tailwind inside Next | Installed now, used from phase 3. Approved by the user |
| `storybook`, `@storybook/react-vite`, `@storybook/addon-a11y` | 11.0.1 | Component workshop and in-browser axe panel | D-09, D-16 |
| `@testing-library/react`, `jsdom` | 16.3.3, 31.0.1 | Component tests | D-16 |
| `axe-core` | 4.14.1 | Automated accessibility check in tests | Approved by the user |
| `@types/react`, `@types/react-dom` | 19.3.3, 19.3.0 | Types | Approved by the user in phase 1 |

Two packages came in on their own as required peers: `vite` (needed by `@storybook/react-vite`) and `@testing-library/dom` (needed by `@testing-library/react`). They are not declared by us.

> **Changed after review:** `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge` and `lucide-react` were removed. Tailwind is now the only UI library. Dialog and tabs are native/hand-built, icons are inline SVG. See "Dropping the shadcn stack" at the end.

## Design tokens (`src/styles/globals.css`)
- **What:** CSS variables for background, text, muted text, borders, primary blue, bubble colours (own, other, failed text) and notice colours, in a light and a dark set (`prefers-color-scheme`). Mapped to Tailwind colour names with `@theme inline`. Reduced-motion users get almost no animation.
- **Why:** A Telegram-like layout with our own colours (no Telegram names or assets, plan hole 17). One place to change the look.
- **How:** `styles/tokens.test.ts` reads the file and checks 16 text and background pairs in both themes for WCAG AA (4.5:1). It caught one real failure: the failed-message text was too faint on the dark green bubble, so it got its own token.

## Primitives (`src/components/ui/`)
- **What:** `button`, `input`, `textarea`, `skeleton`, `avatar`, `icons`, written by hand.
- **Why:** Only what is used; nothing generated or downloaded.
- **How:** Button variants are plain lookup objects; `cn()` joins class names. The avatar is decorative (hidden from screen readers) because the name is always shown next to it.

## The chat components (`src/components/<name>/`)
Each component has its own folder with the component, its stories and its tests side by side (changed after review, replacing one big `chat` folder):

```
src/components/
  sidebar/            sidebar.tsx  sidebar.stories.tsx  sidebar.test.tsx
  message-bubble/     ...
  message-list/       ...
  composer/           ...
  status-banner/      ...
  chat-tabs/          ...
  create-chat-dialog/ ...
  chat-shell/         ChatShell and ChatHeader
  ui/                 small building blocks: button, input, textarea, skeleton, avatar, icons
```
Sample data shared by stories and tests lives in `src/test/fixtures.ts`, next to the axe helper `src/test/a11y.ts`. (Not `__mocks__`: Vitest and Jest reserve that name for module mocks.)
All take plain data and callbacks and all text through props (D-15). None reads a store or calls the transport.

### Sidebar (with the list item inside)
- **What:** A `nav` landmark with the chat list. Each row: avatar, title, preview, time, unread badge. Loading skeletons and an empty text.
- **Why:** Assignment A1. The active chat is marked with `aria-current="page"` and a colour, so it works without colour too. The unread count is also given in words for screen readers (`unreadLabel`).
- **How:** `linkAs` takes the router link (next/link in phase 3), so the component does not depend on Next and navigation does not reload the page. The row is `memo`ised, so a new message in one chat does not re-render every row.

### MessageBubble
- **What:** One message: text, time, sender name in groups, and for own messages a status (pending, sent, failed) with an icon and a hidden text label. Failed shows a "Retry" button.
- **Why:** Optimistic send with retry (plan section 5.4). Text is always rendered as text; a test puts `<b>` and an `<img onerror>` in a message and checks nothing becomes an element.

### MessageList
- **What:** A scrolling `role="log"` with a polite live announcement, empty and loading states, and a typing line at the bottom. Scrolls to the newest message.
- **Why:** Screen readers announce new messages. Phase 7 replaces the plain list with virtual scrolling; the props stay the same.

### Composer
- **What:** Textarea and send button. Enter sends, Shift+Enter adds a line, IME composing is respected. It checks the text itself with the shared `messageText` rule and shows an error (`role="alert"`) for empty or too long text.
- **Why:** Assignment A5 (no empty message), and the same rule as the server. It sends the cleaned text and clears itself.

### StatusBanner
- **What:** A large chip for offline, connecting and error, with an optional detail ("Error ID: …") and action button. Errors use `role="alert"`, the rest `role="status"`.
- **Why:** Replaces the planned `OfflineChip` and error banner with one component.

### ChatTabs
- **What:** Tabs where each tab maps to a component (`panels`), and `useChatTabs()` lets any panel read the active tab from context. Follows the WAI-ARIA tabs pattern: `tablist`/`tab`/`tabpanel`, one tab in the tab order, arrow keys, Home and End.
- **Why:** Assignment B5 (no prop drilling, dynamic components). Only the active panel renders.

### CreateChatDialog
- **What:** A dialog with a checklist of people. One person makes a direct chat; two or more show a group-name field. Validated with the shared `createRoomRequest` schema.
- **Why:** Bonus B1. The native `<dialog>` element opened with `showModal()` gives focus trapping, Escape to close and an inert page behind it; it is labelled with `aria-labelledby` and `aria-describedby`. The failure text of a request is passed in by the caller, already decoded from the error code.

## Storybook (`apps/web/.storybook`, `*.stories.tsx`)
- **What:** 21 stories, one per real state: sidebar (with unread, loading, empty), bubble (pending, sent, failed, group, long text), list (conversation, typing, empty, loading), composer (empty, draft, disabled), banner (offline, connecting, error with ID), tabs, dialog (default, server error).
- **Why:** D-09 and the plan's phase 2. Telemetry is turned off. `src/test/fixtures.ts` holds the sample data and texts shared by stories and tests.
- **How:** `pnpm --filter web storybook` to run, `pnpm --filter web build-storybook` to build (output is git-ignored). The a11y addon is set to report violations as errors.

## Checks and results
- `build-storybook`: builds.
- **Axe in a real browser** (Chrome, dark scheme), all 21 stories, all rules including colour contrast, except the page-level "content must be inside landmarks" rule, which does not apply to a single component: **0 violations, 85 text elements passed the contrast check** (after the shadcn removal; 68 before). The dialog stories were confirmed to be real modals (`:modal`).
- **Axe in tests** (jsdom, structure, names, roles, ARIA; contrast is not possible there): runs on every component state.
- 60 web tests: 28 component, 32 contrast pairs; behaviour covered includes empty-message blocking, Enter and Shift+Enter, retry, tab switching, dialog flows, router link swapping.
- Lint, typecheck and format are clean for the whole repo.

## Problems met and how they were fixed
1. `no-nested-ternary` and "components created during render" lint errors in Sidebar and MessageList. Replaced with a `let body` chosen by `if` branches.
2. The dialog tests failed because the fixture ids were `u1`, `u2`; the dialog rightly checks for UUIDs. Fixtures now use real UUIDs.
3. ESLint kept a stale cache for `.storybook` files. Deleting `.eslintcache` fixed it (the cache is git-ignored).
4. Contrast: failed-message text (see tokens).

## Dropping the shadcn stack (user request, after the first version)
- **What:** Removed `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` (77 packages less in the lock file). Tailwind (with its Vite and PostCSS plugins) is the only UI dependency left.
- **Why:** Fewer dependencies to read, update and explain. The parts we used are small.
- **How:**
  - Dialog: native `<dialog>` and `showModal()`. Tests use a small fallback because jsdom has no `showModal`; the real browser check proves the modal behaviour.
  - Tabs: written to the WAI-ARIA pattern (about 70 lines), with a keyboard test.
  - Icons: seven inline SVG components in `ui/icons.tsx`.
  - `cn()` is now a plain join. Without `tailwind-merge`, two conflicting utilities on one element are no longer resolved for us, so the active sidebar row and the skeletons were rewritten so no element receives conflicting classes.
- **Trade-off:** more of the accessibility behaviour is our own code now (tabs). It is covered by tests and the browser axe run.

## Mobile first (user request, after the first version)
- **What:** The base styles are for a phone and larger screens add to them (`md:`), never the other way round. New `chat-shell.tsx` with two parts:
  - `ChatShell`: on a phone one pane at a time. The chat list is the home screen and an open chat covers it. From the `md` breakpoint (768px) the list and the chat sit side by side. With no chat open, wide screens show a placeholder text.
  - `ChatHeader`: title, subtitle and a back link that only exists below `md`.
- **Why:** Most chat use is on a phone, and a two-pane layout does not fit there. Also the assignment grades UI and accessibility; a layout that breaks on a phone would lose both.
- **How, rules applied to every component:**
  - Touch targets are at least 44 by 44 pixels (buttons, tabs, list rows, the checkbox rows in the dialog, the back link). Buttons do not shrink in a narrow row (`shrink-0`).
  - Text fields use 16px text on phones. Smaller text makes iPhones zoom in when a field gets focus.
  - `h-dvh` for the full-height shell, so the mobile browser's address bar does not hide the composer.
  - Safe-area padding on the header (top), the composer and the dialog (bottom), for phones with a notch or home bar. This only takes effect once the page sets `viewport-fit=cover`; that goes into the Next layout in phase 3.
  - Message bubbles are up to 85% wide on phones, 75% on larger screens. The offline and error banner is a full-width rounded block on phones and a centred pill from `sm`.
  - The new-chat dialog is a bottom sheet on phones (full width, rounded top) and a centred card from `sm`.
  - `hover:` styles in Tailwind v4 only apply on devices that can hover, so touch screens do not get stuck hover colours.
- **Stories:** `ChatShell` has `PhoneList`, `PhoneChat` (both start in Storybook's phone viewport) and `Desktop`.
- **Checks in Chrome** (axe with WCAG 2.2 AA rules including target size, plus best-practice rules): every story at 375px wide, the three shell stories also at 320, 768 and 1280px: no horizontal overflow, every interactive element at least 44 by 44, 0 axe violations, and the right panes visible at each width (phone list shows only the list, phone chat only the chat, 768 and up both).
- **Problems found by that check, and fixed:** the Send button squeezed to 38px wide in a narrow row (it needed `shrink-0`); the small buttons ("Retry", "Try again") were 40px tall; four stories overflowed by 9px because my story wrapper was fixed at 384px (a story problem, not a component one).
- **Tests:** 3 new component tests for the shell (pane switching classes, both panes from `md`, back link only on small screens). The tests cannot evaluate media queries, so the real layout is proven by the browser check above.
