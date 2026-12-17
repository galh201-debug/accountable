# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first: it summarizes the whole product as it stands today and indexes the detail in `docs/specs/`, one file per area. Then read only the area files the current change touches.

- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: coding standards to follow when writing code
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Before starting

- Keep asking the user questions until you are about 90% sure what they want: scope, structure and any choice they'd want a say in. Ask up front, not after the work is done.

## Changes

- Each change has a folder, `docs/changes/<branch name>/`, with its `intent.md` (why and what) and `plan.md` (how).
- Read only the current change's folder. Other folders are history and may be out of date.
- When a change alters what the product does, update the area files in `docs/specs/` that it affects in the same change. Update `docs/spec.md` too if the summary, index or open points change.

## Deploy

- At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`.

## Testing

- `npm run check` runs every check: formatting (Prettier, ruff), lint and a complexity limit of 15 (ESLint, ruff), types (tsc, ty), secrets (gitleaks), then `npm test`. It fails if any of them fails.
- `npm run check:quick` is the same without the end-to-end tests. `npm run format` fixes the formatting.
- Fix what the checks find. Don't weaken or silence a rule; if one doesn't suit the project, ask first.
- `npm test` runs everything: the spec check, backend (pytest), frontend unit tests (Vitest) and end-to-end tests (Playwright). It stops and exits non-zero if any layer fails, or if backend or frontend unit test coverage is under 80%.
- Run `npm run check` before saying work is done. Fix failures until it passes; do not skip or weaken tests to get a pass.
- It uses its own database and ports, never `data/`. It takes a couple of minutes.

- After starting the app for a check, stop it and confirm its ports are free: stopping the npm command can leave the servers running. Stop the process that owns each port and its children too (uvicorn's reload worker is a separate process that keeps port 8000), then check the ports again.
- Report a check's result from its own exit code. Don't run it as `npm run check; echo $?` in the background: the reported exit code is then `echo`'s, which is always 0.

## Hooks

- Before each commit, lefthook (`lefthook.yml`) formats the staged files, then runs lint, types and gitleaks. Don't skip it with `--no-verify`.
- In Claude Code (`.claude/settings.json`), `npm run check:quick` runs when a turn ends, unless no file changed since the last passing check. It sends a failure back once.
- Checks and tests run one at a time (`scripts/one-check.mjs` holds a lock in `.git`), because they share the coverage folders and the test ports. A second `npm run check` waits for the first; the turn-end check skips while another check runs.
- Claude Code may not edit `.env`, and any shell command that names it is blocked too. Ask the user to make the change.
