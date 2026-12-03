# Retrospective build log

One entry per module, service, tool or generated file. Each answers three questions:

- **What?** What it is and where it lives.
- **Why?** The reason it exists and which decision (D-xx in `.plans/chat-app/decisions.md`) it serves.
- **How?** How it was set up, and how to check it works.

Read `refactor-1-simplification.md` after phase 0 and 1: it changes some of what they describe (no config package, uuid keys, no roles).

Rules for keeping this up to date:

- One file per phase: `phase-0-bootstrap.md`, `phase-1-…`, and so on.
- Every new dependency, config file or generated artefact gets an entry in the phase that adds it.
- Where a step went wrong or was changed, say so. Honest notes help the reviewer more than a clean story.

| Phase                        | File                                         |
| ---------------------------- | -------------------------------------------- |
| 0 Bootstrap                  | [phase-0-bootstrap.md](phase-0-bootstrap.md) |
| 1 contracts + db + logger    | [phase-1-contracts-db-logger.md](phase-1-contracts-db-logger.md) |
| R1 simplification            | [refactor-1-simplification.md](refactor-1-simplification.md) |
| 2 components + Storybook     | [phase-2-components.md](phase-2-components.md) |
| 3 web on MockTransport       | not started                                  |
| 4 Auth                       | not started                                  |
| 5 messaging service          | not started                                  |
| 6 web on live transport      | not started                                  |
| 7 Bonus UI                   | not started                                  |
| 8 CI + Railway               | not started                                  |
| 9 Docs                       | not started                                  |
