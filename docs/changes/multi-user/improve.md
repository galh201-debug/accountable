# Improve: sign-in, search and a user menu

What went wrong on this change, one line each. Mistakes seen twice go into AGENTS.md, REVIEW.md or the checks.

- Arrowing through search results could choose one scrolled out of sight. Unit tests can't see layout; found by ui-check, now covered end to end. Seen once.
- `docs/STATUS.md` was not brought up to date until the review asked. Seen twice: dark mode's counts were stale. Covered by step 3 of `docs/IMPROVE.md` and the "Update `docs/STATUS.md`" line in AGENTS.md; a rule was added to `docs/REVIEW.md`.
- Test counts in `docs/STATUS.md` had to be refreshed from a new run. Seen twice, same rule.
- Servers started for a check kept ports 8000, 5173 and 54329 busy after being stopped. Seen twice (also dark mode). A line was added to AGENTS.md.
- An end-to-end test wrote screenshots into an earlier change's folder, so every run rewrote history. It now writes to `e2e/screenshots/`. Seen once.
- The review found no startup check for the publishable key or, on Render, the database address. Fixed. Seen once.
- Existing layout faults that no check catches (pipeline page and, at 1024 px, deals table scroll sideways). Not caused by this change. The pipeline one was also seen on 8 Dec and is still open.
- The restart test used a fixed port, and on Windows left its server running. A server from 8 Dec answered for the new one, so the test proved nothing. It now takes a free port and stops the whole process tree. Seen once.
