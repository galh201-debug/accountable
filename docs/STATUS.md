# Status

The MVP is built, phases 0 to 8 of `docs/changes/mvp/plan.md`. Phase 9 (the manual walkthrough) is for a person and is not done yet.

## The Copilot (branch `copilot`)

Built per `docs/changes/copilot/plan.md`, steps 1 to 9. ui-check, the review and their fixes are done, and `docs/IMPROVE.md` was followed (`docs/changes/copilot/improve.md`). Not yet merged into `main` or deployed.

- A "Copilot" button in the top bar opens a chat panel on the right of every page. It answers questions about the records through look-up tools, and proposes changes (create and edit records, move a deal, log an activity, mark a follow-up done or not) as change cards that run only after Confirm. It has no delete tool.
- Backend: `backend/app/copilot/` (model client, look-ups, change cards, the conversation loop, routes). Frontend: `frontend/src/features/copilot/`.
- `httpx` moved from the dev tools to the app's dependencies; nothing new was downloaded.
- A message typed before the panel has checked for a key is still sent. Without a key, the backend answers with the no-key message.

### Setting the key

Put `OPENROUTER_API_KEY=<your key>` in `.env` (from openrouter.ai, Keys), then start the app again. `OPENROUTER_MODEL` is optional; empty or unset means `openrouter/free`. On Render, enter `OPENROUTER_API_KEY` by hand in the service's environment (`render.yaml` lists it with `sync: false`).

### Test results (Windows, 17 Dec 2026)

`npm run check` passes.

| Layer | Result |
| --- | --- |
| Backend (pytest) | 295 tests, 98% coverage (74 of them for the Copilot) |
| Frontend (Vitest) | 210 tests, 98% line coverage |
| End to end (Playwright, stand-in Supabase and stand-in OpenRouter `e2e/fake-openrouter.mjs`, port 54330) | 71 tests, 9 of them for the Copilot |
| Spec check | every automated ID, R-COP-1 to R-COP-27 included, has a test |

### ui-check (17 Dec 2026)

Run on `npm run dev:fake`, signed in, at 1440 and 1024 px, light and dark. Everything worked. Fixed after it:

- The message box sat mid-panel (the app-wide form style made it grow); it is now at the bottom and the conversation fills the height.
- With the panel open the page is narrower than its wide layout expects, so the Pipeline summary chips and the Dashboard charts were squeezed. The narrow layout now follows the page's own width (a container query on `main`), not the window's, so it applies beside the panel too. With the panel closed nothing changes.
- At 1024 px the panel now starts below the top bar, so search and the Copilot button stay in reach.
- Percentages, money and dates in a change card's effect lines use the mono font (spec 2.4).
- The message box's focus ring sits inside the box.

Left as is: in dark mode the panel colour is close to the page's (as the spec sets it). Already there before this change: at 1024 px the Pipeline page scrolls sideways as a whole, not only the board.

### Review (17 Dec 2026)

The reviewer agent checked the branch against `main`. Fixed, each with tests:

- Confirm answered 409 when the model's reply held more than the card's call (a look-up, or a second change told to wait). The confirm route now looks for a call of the model's last reply that has no result yet (`conversation.waiting_calls`).
- Errors other than OpenRouter's known ones (an undecodable reply, a broken `OPENROUTER_BASE_URL`, a database error in a look-up or a change) now end with the plain "couldn't answer" problem, or a failed step, or "Something went wrong, so nothing was changed." on the card, in place of a broken stream. The details go to the server log.
- Limits: at most 8 tool calls of one model reply run; a tool result is cut at 30,000 characters; confirm also keeps only the last 20 earlier messages; the history the browser sends back is capped in size (per message, per tool call and in all).
- The person's name stays in the model's instructions: every record carries who added and last changed it, so without the name the model can't answer "what did I add this week?". The privacy note now says so: "Questions, the records the Copilot reads to answer them, and your name, go to …" (R-COP-21).

Left as minor, not fixed: the check and the run of a confirmed change are two transactions (a change in the milliseconds between them isn't caught); the card is checked for being true, not for being what the model proposed (it still runs only as the signed-in person, with the API's rules); after a Cancel the model's earlier arguments come back to it as its own words.

### Checks run one at a time

A full `npm run check` once failed on frontend coverage (79% of functions, under the 80% floor) while every test passed: the turn-end hook's `check:quick` ran at the same time and both wrote `frontend/coverage`. Now `check`, `check:quick` and the `test*` scripts run through `scripts/one-check.mjs`, which holds a lock in `.git/check-running.lock`: a second check waits, the turn-end hook skips (and checks at the next stop), and a lock left by a stopped check is taken over. Tests: `backend/tests/test_one_check.py` and two in `test_agent_hooks.py`.

### Not checked yet

- The Copilot against the real OpenRouter and `openrouter/free`. The tests only use scripted replies, so how well a free model picks tools and asks when unsure (R-COP-7, R-COP-8) is untried.
- Telling the day's limit from the minute's relies on OpenRouter's error message naming the day's limit ("free-models-per-day"); this has not been seen from the real service.
- The panel in dark mode at 1024 px. ui-check looked at light and dark at 1440 px and light at 1024 px, before its fixes; the fixes were looked at in light mode at 1440 and 1024 px.
- The Copilot on the deployed Render app.

`npm run dev:fake` also starts the stand-in OpenRouter, so there the Copilot gives the end-to-end tests' scripted replies (try "Which deals close this month?" or "Move <deal> to Won").

## Sign-in, search and a user menu (branch `multi-user`)

Built per `docs/changes/multi-user/plan.md`, all three phases. Merged into `main`, pushed and deployed to Render.

- Sign-in with email and password; every API route needs it. Records show who added and last changed them.
- The data is in Postgres on Supabase when `DATABASE_URL` is set, with migrations. Without it, the local SQLite file.
- A search box in the top bar, and a menu under your initials with Light, Dark, System and Sign out.

### Test results (Windows, 13 Dec 2026)

| Layer | Result |
| --- | --- |
| Backend (pytest) | 215 tests, 98% coverage |
| Frontend (Vitest) | 175 tests, 98% line and 90% function coverage |
| End to end (Playwright, installed Chrome, stand-in Supabase) | 62 tests, each also fails on any browser console error |
| Spec check (`scripts/check-spec-coverage.mjs`) | every automated ID in `docs/spec.md` has a test that names it |

### Checked against the real Supabase (10 Dec 2026)

- The built app started with `npm start` over the session pooler, created the tables and loaded the sample data.
- Tokens are signed with an asymmetric key (ES256), and sign-ups are off.
- Reading each table with only the publishable key returns no rows.

### Still to do

- [x] Sign in at http://localhost:8000 after `npm run build` and `npm start`, add a record, restart, and see it is still there (success criterion 6). Done by Gal, 13 Dec 2026.
- [x] Turn off Supabase's Data API. Done, confirmed by Gal.
- [x] Deploy to Render: set the region in `render.yaml`, push, enter the three settings, check the first build log.
- [x] On the deployed address: sign in, search, change the theme, sign out. Done, confirmed by Gal.

### Found by ui-check (10 Dec 2026)

Fixed on branch `copilot`: Edit contact and Edit deal showed "No organization" and "No main contact" on a freshly loaded page although both were set. Saving did not remove the links.

Fixed: a long email on a detail page now wraps after the "@", not in the middle of a word.

Not fixed, because each is also on `main`:

- The pipeline page scrolls sideways as a whole, not only its board.
- The dashboard has a blank area below Recent activity at 1280 px. This branch's "Added by" lines make the page, and the area, a little longer.
- Large amounts wrap onto two lines in the deals table. At 1024 px every amount does, and the table spills past its panel.
- The month labels in "Deals won by month" are crowded.
- "Late" on an organization page is plain grey, and phone numbers in the contacts table are not in the number font.

### Setting up Supabase

For a new Supabase project, in its dashboard:

1. Turn **off** "Allow new users to sign up" (Authentication > Sign In / Providers).
2. Check that tokens are signed with an asymmetric key (Project Settings > JWT Keys: ECC or RSA, not the legacy shared secret).
3. Turn off the Data API (Project Settings > Data API).
4. Put `DATABASE_URL` (the **session pooler** string), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env`.
5. Add the people (Authentication > Users > Add user), then set each full name in the SQL editor:

```sql
update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', 'Their Name')
where email = 'their@email.com';
```

A name appears from the person's next sign-in.

### Good to know

- With `DATABASE_URL` in `.env`, `npm run dev` uses Supabase, and `npm run seed` refuses to run.
- Records in the old local file show "Sample data", including any typed by hand. A copy of the file from before the change is `data/accountable-before-multi-user.db`.
- Render's free plan sleeps when idle, so the first visit can take about a minute. A free Supabase project pauses after a week unused.

## How to run

You need Node.js 24 or later, [uv](https://docs.astral.sh/uv/) Google Chrome (only for the end-to-end tests) and [gitleaks](https://github.com/gitleaks/gitleaks) (for `npm run check` and for committing).

```
npm install        once, to install the frontend and test tools
npm run dev        starts the backend (port 8000) and the frontend (port 5173); open http://localhost:5173
npm run dev:fake   the same with a stand-in Supabase, a stand-in OpenRouter and a throwaway database; sign in as ada@example.com / made-up-password
npm run build      builds the frontend
npm start          runs the built app as Render does, on http://localhost:8000
npm run seed       resets a local database to the sample data
npm test           runs the spec check, the backend, frontend and end-to-end tests
npm run check      formatting, lint, types and secrets, then npm test
npm run check:quick  the same without the end-to-end tests
npm run format     fixes the formatting
```

- Without a database address in the settings, the first start creates `data/accountable.db` and fills it with the sample data. Delete that file, or run `npm run seed`, to start again. Sign-in needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` either way.
- `npm test` uses its own database in `e2e/.tmp` and its own ports (8765, 5199). It never touches `data/` or Supabase. It builds the frontend first, so allow a couple of minutes.
- Systems tried: **Windows only**. Commands are npm scripts with no shell-specific syntax, but Mac and Linux have not been run.

## Decisions made while building

- **R-DATA-6 is built as written** (deleting a contact clears it from its deals, the deals stay). Still unconfirmed by Gal. It lives in one place: `ON DELETE SET NULL` on `deals.contact_id` in `backend/app/db.py`.
- **A deal moved to Won with no close date, or a future one, gets today's date.** Otherwise it would not count in "revenue won this month".
- **The funnel leaves Lost deals out**, since the app does not record how far a lost deal got.
- **Stage-change entries cannot be edited, completed or deleted on their own.** They go when the deal goes. Deleting the deal's main contact keeps them (they are unlinked from the contact and not counted in its delete confirmation).
- **A Won deal never has a future close date**, also when only the date is edited.
- **Card order** is a number between neighbours, renumbered when the gap gets under 0.001. Where a card lands is decided from where the cards and columns were when the drag began (`frontend/src/lib/drop.ts`), so what you see on drop is what is saved.
- **Python**: written for 3.12 and later, run here on 3.14.
- **End-to-end tests run against a production build** (`vite build` then `vite preview`), because the dev server was too slow to load on this machine.

## Fixes (8 Dec 2026)

- **The server now saves a change before it answers.** Before, a quick reload of the data could get the old values. `get_conn` is used with `scope="function"` (FastAPI 0.121 or later); `backend/tests/test_commit_order.py` covers it.
- **End-to-end timing:** some tests checked before the page or the save was ready, or clicked inside the short pause after a drag. They now wait first; what they expect is unchanged.

## Dark mode (9 Dec 2026, branch `dark-mode`)

Built per `docs/changes/dark-mode/plan.md`, phases 0 to 5. `npm run check` passes: backend 148 tests, frontend 123 tests (97% line coverage), end to end 52 tests.

- Light, Dark and System are in the menu under your initials (they replaced this branch's toggle on the rail). The choice is saved in local storage (`accountable-theme`); an inline script in `frontend/index.html` applies it before the first paint.
- Every color is now a token in `frontend/src/styles/base.css`; the dark values are in the `:root[data-theme="dark"]` block. Stage colors in `stages.ts` and the chart colors read tokens as CSS variables.
- Light mode is unchanged: all 12 light screenshots were byte-identical to the pre-change baseline after the token move.
- `frontend/src/lib/contrast.test.ts` checks every dark text pair at 4.5:1 and icons and chart marks at 3:1. Adjusted shades are listed in `docs/specs/look-and-quality.md` section 2.5.
- Screenshots: `docs/changes/dark-mode/` (dashboard and pipeline, light and dark).
- The light-mode contrast gap in the manual list below is unchanged.
- Unit tests stub `localStorage`, because Node's own `localStorage` hides jsdom's (`frontend/src/test/storage.ts`).

## Requirement IDs

Automated: each has at least one test naming it (see the spec check). Manual checks, tick when done:

- [ ] R-DASH-7 Charts: hover details, labelled axes, readable values. *Axes and labels checked by eye on a screenshot; hover tooltips not tried by hand.*
- [ ] R-QA-1 Light and dark mode at 1024 px and up. *Dark mode checked by eye on screenshots at 1440 px; not at 1024 px.*- [ ] R-QA-3 Text contrast and keyboard focus. *Focus ring and tab order are tested. A contrast check has not been run. Known: white text on Raspberry (the Late tag, Delete button) and on Cerulean is about 3.4:1 and 4:1, below 4.5:1 for small text. The brand specifies those pairings, so this needs a decision.*
- [ ] R-QA-5 Full walkthrough in a real browser, every section and action, console open.

## Not done

- **Phase 9 manual walkthrough** (R-QA-5). The automated tests cover every action in `docs/spec.md`, but passing tests is not enough (R-QA-5).
- Mac and Linux runs.
- 1024 px layout check.

## Design

- **Chosen design: mockup 3, "Compact"** (`docs/mockup/mockup-3-compact.html`). Screenshots: `mockup-3-compact-dashboard.png` and `mockup-3-compact-pipeline.png`. Two other layouts were drawn and not chosen; they are on the branch `worktree-mockups`.
- **Compared with the mockup in a browser (7 Dec 2026)** and the dashboard and pipeline layouts brought in line: header "Add deal" button, four summary tiles (follow-ups tile added, deals-won count moved into the revenue tile's note), donut of expected revenue, centred funnel, stage band in the pipeline strip, mockup icons, wider board columns. The "Search records" box and the initials avatar, not built then, were added on 10 Dec. Side-by-side pictures: `e2e/.tmp/cmp/` (not committed).
- Screenshots of the built app are written to `e2e/screenshots/` by the end-to-end run, for comparing by eye.

## Subagents

- Added two Claude Code subagents in `.claude/agents/`: `reviewer` (reviews a branch against `docs/REVIEW.md`) and `ui-check` (checks the running app in the browser). Both were run once on 2026-12-08: `ui-check` on the Dashboard and Pipeline of the `main` app (found sideways page scroll on Pipeline, a scrolling sidebar on Dashboard and brand issues, none fixed yet), `reviewer` on commit `4178c0f` (nothing important, four nits).
- Added a hook, `.claude/hooks/reviewer_readonly.py`, that blocks any `reviewer` command not on its list of reading commands. Tested on sample commands. The `reviewer` run had no blocked commands, so blocking inside a run is still unconfirmed.

## Checks (8 Dec 2026)

- Added `npm run check`, `check:quick` and `format`. See `docs/changes/harness/`.
- Two exceptions, agreed by Gal: the secret scan of files on disk also skips `.venv`, `node_modules.broken` and `.claude/worktrees` (`gitleaks.toml`), and one lint line is exempt for TanStack Table (`DataTable.tsx`).
- Fixed along the way: two ways round the `reviewer` read-only hook; deleting an activity and marking a follow-up now show an error when they fail; "1 deals" wording; Enter opens a focused pipeline card.
- `npm audit` reports advisories in the test tools (Vitest and what it uses). Fixing them means a major upgrade, not done.

## Hooks (8 Dec 2026)

- **Before a commit** (`lefthook.yml`, installed by `npm install`): formats the staged files, then lint, types and gitleaks. About 35 seconds here. Tested with real commits in a copy of the repo.
- **End of a Claude Code turn** (`.claude/hooks/check_on_stop.py`): runs `npm run check:quick` only if a file changed since the last passing check (the result is kept in `.git`), and sends a failure back once. Since 17 Dec it skips while another check runs (see "Checks run one at a time"). Tested in separate Claude Code sessions: first turn checked, an unchanged turn skipped (6 s instead of over 2 minutes), a planted lint error blocked once.
- **`.env` protection** (`.claude/hooks/protect_env.py`): blocks file edits, and any shell command that names `.env`, even one that only mentions it. It cannot catch a script that builds the name indirectly.

## CI (9 Dec 2026)

- GitHub Actions (`.github/workflows/ci.yml`) now runs `npm run check:quick`, so it leaves out the end-to-end tests. They still run on your computer in `npm run check`. The Playwright report upload step was removed, since only those tests produced it.

## Documents

- `docs/spec.md` (was `specs.md`) now describes the whole product and is the first thing to read. The MVP's intent and plan are in `docs/changes/mvp/`, kept as written, so the paths inside them are the old ones.
- Coding standards are in `docs/STANDARDS.md`. `AGENTS.md` points to them and `docs/REVIEW.md` has a review pass for them.
- The spec is split: `docs/spec.md` is a summary with an index, and the detail is in `docs/specs/`. The spec check (`scripts/check-spec-coverage.mjs`) and the `ui-check` agent read the area files too.
