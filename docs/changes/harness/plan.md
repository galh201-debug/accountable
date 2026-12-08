# Plan: harness

1. Add the tools and their configuration: `eslint.config.mjs`, `.prettierrc.json`, `gitleaks.toml`, `e2e/tsconfig.json`, the ruff settings in `pyproject.toml`, coverage thresholds.
2. Run `npm run format`, then fix lint, type and coverage findings.
3. Update `AGENTS.md` and the docs, then run `npm run check`.
4. Add the hooks: `lefthook.yml`, and two Python hooks registered in `.claude/settings.json`, with tests in `backend/tests/test_agent_hooks.py`. Try each one in a copy of the repo.

## Choices

- Lint, format and type checks also cover `e2e/`, `scripts/` and `.claude/hooks/`.
- Line width is 120 for Prettier and ruff, close to how the code was already written.
- Warnings fail ESLint.
- ESLint 9, because the accessibility plugin does not support ESLint 10 yet.
