# Intent: harness

## Why

So that people and coding agents get the same, automatic answer to "is this change good enough?".

## What

- `npm run check` fails if any of these fails: Prettier and ESLint (recommended TypeScript, React Hooks and accessibility rules), ruff format and ruff check, a cyclomatic complexity limit of 15, tsc and ty, gitleaks (allowing the git-ignored `.env`), and `npm test` with at least 80% unit test coverage.
- `npm run check:quick` is the same without the end-to-end tests.
- `npm run format` fixes the formatting.
- What the checks find is fixed without weakening rules. A rule that doesn't suit the project is raised with Gal first.
- A lefthook pre-commit hook formats the staged files, then runs lint, types and gitleaks, without the tests.
- A coding agent hook runs `npm run check:quick` at the end of a turn, if any file changed since the last passing check, and sends a failure back, blocking only once.
- A coding agent hook blocks any edit to `.env`.
