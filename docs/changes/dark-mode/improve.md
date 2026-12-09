# Improve: dark mode

What went wrong on this change, one line each. Mistakes seen twice go into AGENTS.md, REVIEW.md or the checks.

- `npm run check` passed on the first run at Deploy. No review findings were recorded for this change, and no corrections from the person about the code.
- Node's own `localStorage` hides jsdom's in unit tests. Fixed with `frontend/src/test/storage.ts`. Seen once.
- Test counts in `docs/STATUS.md` were stale after the change (143/104/43 against 148/123/52). Fixed. Seen once, so only logged.
- A leftover `npm run dev` kept ports 8000 and 5173 busy at the end of the session. Stopped on request. Seen once.

No harness rule added: nothing happened twice.
