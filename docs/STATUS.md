The app is not on the `subagents` branch. The built MVP is on `main`.

- Added two Claude Code subagents in `.claude/agents/`: `reviewer` (reviews a branch against `docs/REVIEW.md`) and `ui-check` (checks the running app in the browser). Both were run once on 2026-12-08: `ui-check` on the Dashboard and Pipeline of the `main` app (found sideways page scroll on Pipeline, a scrolling sidebar on Dashboard and brand issues, none fixed yet), `reviewer` on commit `4178c0f` (nothing important, four nits).
- Added a hook, `.claude/hooks/reviewer_readonly.py`, that blocks any `reviewer` command not on its list of reading commands. Tested on sample commands. The `reviewer` run had no blocked commands, so blocking inside a run is still unconfirmed.
