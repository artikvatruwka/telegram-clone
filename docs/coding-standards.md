# Coding standards

The toolchain makes these decisions, not reviewers. Formatting belongs to Prettier, code shape
belongs to ESLint, and type strictness belongs to `tsc`. If code and a rule disagree, either fix
the code or change the rule here in the same pull request.

Run the same four checks as CI:

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
```

Use `pnpm format` and `pnpm lint:fix` for the mechanical fixes.

## Formatting

Prettier is the only formatter. The config in `prettier.config.mjs` is explicit: 100 columns,
2 spaces, no tabs, double quotes, semicolons, trailing commas everywhere, LF line endings,
no single JSX attribute per line. Do not hand-format around Prettier.

## Functions: declarations for names, arrows for callbacks

- Named production functions are `function` declarations.
- Arrow functions are for inline callbacks, React props, and small test-local helpers.
- React named components are `function` declarations; unnamed components passed as props are
  arrows.
- Never assign a function expression to a variable (`const f = function () {}`).

This keeps stack traces readable, hoisting predictable, and the review diff small.

## Variables

- `const` unless reassignment is genuinely required, then `let`. `var` is banned.
- One declaration per statement.
- Destructure objects (`const { id } = room`), not repeated member access.

## Control flow

- Return early. An `else` after a `return` or `throw` is an error.
- Do not nest `if` inside `else`; flatten it.
- No nested ternaries. A ternary picks one value, not a decision tree.
- Use `switch` when at least two branches compare the same value for equality. Keep a `default`
  and make the switch exhaustive; no fallthrough.
- Keep one return shape per function (`consistent-return`).

## Short-circuit and nullish checks

- Conditions must be boolean or an explicit comparison. Strings, numbers, nullable booleans and
  `any` are not truthy tests.
- Check nullish values explicitly: `value !== undefined`, `value !== null`.
- Treat "has text" as `value !== undefined && value !== null && value !== ""`; the web app uses
  `hasText` from `apps/web/src/lib/utils.ts`.
- Use `??` and `??=` for defaults, and optional chaining for optional access. Do not use `||` as
  a nullish fallback.
- Do not silence `no-unnecessary-condition`; if the types say a check cannot fail, remove it or
  fix the type. Third-party types that lie (NextAuth's `user` in `jwt`) are worked around with a
  typed field that can actually be null (`account !== null`).

## Async

- No floating promises. Use `await`, or `void promise` when intentionally firing and forgetting.
- No `await` inside loops. Batch the work: fetch in bulk with one query, then iterate over the
  result. If an N+1 query appears, add a repository function that takes many ids/cursors rather
  than adding an `eslint-disable`.
- `require-atomic-updates` is off because it false-positives on plain state assignment; keep
  shared state updates synchronous or inside one transaction.

## Types

- `type` over `interface`.
- No `any`, no non-null assertions, no `@ts-ignore`.
- String-literal unions or `as const` objects instead of enums.
- Type imports are inline: `import { type Foo } from "./foo"`.
- Use `Record<K, V>` for indexed objects.

## Imports

- Imports come first, with a blank line after the block.
- No duplicate imports, no self-imports, no mutable exports.
- Prefer named imports; `import * as` only for namespaces such as the schema module.

## React

- Named components are `function` declarations.
- JSX props are sorted: reserved (`key`, `ref`), then shorthand, then alphabetical, callbacks
  last.
- Boolean props use the shorthand (`disabled`, not `disabled={true}`).
- No array index as `key`, no components defined inside render, no leaked renders
  (`value && <JSX />` is banned; use a ternary).
- No `dangerouslySetInnerHTML`, no unescaped entities, no script URLs.

## Naming and files

- Files are kebab-case (`message-bubble.tsx`, `use-room-messages.ts`).
- Functions and variables are camelCase, components and types are PascalCase, constants are
  SCREAMING_SNAKE_CASE only for true module constants.

## Suppressions

`reportUnusedDisableDirectives` is on, so every `eslint-disable` must still be needed. Suppress a
single line, not a file, and say why. A suppression for `no-await-in-loop` is a design smell: batch
the query instead.
