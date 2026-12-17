# Improve: the Copilot

What went wrong on this change, one line each. Mistakes seen twice go into AGENTS.md, REVIEW.md or the checks.

## Found by the checks while building

- Lint (ruff) and types (tsc) caught small slips as they were written: a test helper argument clashing with a tool argument, a type error in the answer formatter, import order. Fixed at once. Seen once each.
- Prettier failed `npm run check` on a file edited after the last format (`Message.tsx`). Seen once.
- The first full `npm run check` had a gitleaks failure: 408 "secrets" in the git-ignored `test-results/`, Playwright traces holding the made-up test tokens. The folder was deleted with Gal's approval. Seen once.
- End to end found a real race: Enter pressed before the panel had loaded its status sent nothing. Fixed in the product, with a unit test. Seen once.

## Found by ui-check

- The app-wide `form` style (a growing column) leaked into the new panel and put the message box mid-panel. Seen once.
- The pages switched to their narrow layout by the window's width, so beside the panel they were squeezed (Pipeline chips, Dashboard charts). Now a container query on `main`. Seen once.
- At 1024 px the panel covered the top bar; percentages in a change card were not in the mono font (spec 2.4). Seen once each.
- The Pipeline page scrolls sideways as a whole at 1024 px. Not caused by this change. Seen three times now (8 Dec, multi-user, this change) and still open: it needs a change of its own.

## Found by the review

- Confirm answered 409 when the model's reply held more than the card's call. The stand-in model in the tests only ever sent one call per reply, so no test met the shape a real model sends. Seen once.
- Unexpected errors (an undecodable reply, a bad base URL, a database error) broke the stream with no message; there was no cap on tool calls per reply or on the history's size, and confirm skipped the 20-message limit. Seen once.
- The privacy note left out that the person's name goes to the model. The name is needed (records carry who added and changed them), so the note now says so. Seen once.

## Found while running things

- Stopping `npm run dev:fake` or `npm run dev` left their servers on the ports, including uvicorn's reload worker, a separate Python process that kept port 8000 after its parent was stopped. Seen in every change so far (dark mode, multi-user, this one). AGENTS.md now says to stop each port's process and its children, and check again.
- A background `npm run check` was reported as passing (exit 0) while it had failed, twice: the command ended in `; echo "exit $?"`, so the reported code was `echo`'s. AGENTS.md now says not to wrap a check that way.
- The turn-end hook's `check:quick` ran alongside a background `npm run check`; both wrote `frontend/coverage`, and the full run failed on coverage while every test passed. Fixed with a tool: checks now run one at a time (`scripts/one-check.mjs`). Seen once.
- The computer ran low on memory and Claude Code stopped `npm run dev`; a network error stopped the first review run. Both environmental, both resumed. Seen once.

## Corrected by the person

- Gal asked for a commit "as written", and the command went out with an added Co-Authored-By line. Gal stopped it and gave the command again, and it was run exactly as written. Seen once.
- Gal asked whether the checks and ui-check had already run, because the status was unclear after a summary. Seen once.
