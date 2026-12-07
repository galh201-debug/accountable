# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

- `npm test` runs everything: the spec check, backend (pytest), frontend unit tests (Vitest) and end-to-end tests (Playwright). It stops and exits non-zero if any layer fails.
- Run `npm test` before saying work is done. Fix failures until it passes; do not skip or weaken tests to get a pass.
- It uses its own database and ports, never `data/`. It takes a couple of minutes.
