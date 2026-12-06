# Plan: building the Accountable MVP

This plan turns `docs/intent.md` and `docs/specs.md` into a build order. Nothing is built yet, and this document contains no code. Requirement IDs (R-...) are from `docs/specs.md`. The chosen look is the static mockup in `docs/mockup/mockup-3-compact.html`.

## 1. Files that change

The repo has only docs today, so almost everything is new.

### Root

| File | Change |
| --- | --- |
| `package.json` | New. Scripts `dev`, `test`, `seed`. `frontend/` as a workspace. Dev tools to run both servers together (R-RUN-1) |
| `pyproject.toml`, `uv.lock` | New. Python 3.12, FastAPI, SQLAlchemy, pytest, httpx |
| `.gitignore` | Add the database file, `node_modules`, `.venv`, test output |
| `scripts/check-spec-coverage` | New. Fails `npm test` if a spec ID in `docs/specs.md` has no test naming it (section 5) |
| `docs/STATUS.md` | Update at the end of each phase: how to run, what's done |
| `README.md` | Leave as is (course guide) |

### Backend (`backend/`)

| File | Purpose |
| --- | --- |
| `app/main.py` | FastAPI app, routers, error shape `{detail, fields}`, seed on a new database (R-RUN-5) |
| `app/db.py` | SQLite engine, foreign keys switched on, table definitions (SQLAlchemy Core) |
| `app/rules.py` | Stage probabilities, lateness, expected revenue, card ordering, stage-change timeline entries. One place for all business rules |
| `app/schemas.py` | Request and response models, required-field checks (R-DATA-3) |
| `app/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `pipeline.py`, `dashboard.py` | The endpoints in specs 2.3 |
| `app/seed.py` | Sample data with dates relative to today (R-SEED-*) |
| `app/cli_seed.py` | Entry point for `npm run seed` |
| `tests/` | `conftest.py` (fresh test database, R-RUN-6) and one test file per area |

### Frontend (`frontend/`)

| File | Purpose |
| --- | --- |
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite and React setup, `/api` proxy |
| `src/assets/fonts/`, `src/styles/` | Fonts copied from `docs/mockup/fonts`, brand tokens and base styles taken from `docs/mockup/shared/base.css` |
| `src/api/` | Typed API client and TanStack Query hooks, including cache refresh after changes |
| `src/lib/` | Money and date formatting, stage colours and probabilities |
| `src/components/` | App shell and navigation, data table, side-panel form, delete dialog, stage tag, timeline, activity form, empty / loading / error states |
| `src/features/dashboard/` | Summary band, line chart, bar chart, pipeline bars, funnel, follow-ups, recent activity |
| `src/features/organizations/`, `contacts/`, `deals/` | List page, form, detail page for each |
| `src/features/pipeline/` | Board, columns, cards, drag and drop, optimistic move |
| `src/**/*.test.ts(x)` | Vitest tests beside the code |

### End to end (`e2e/`)

| File | Purpose |
| --- | --- |
| `playwright.config.ts` | Uses installed Chrome, starts backend and frontend on a separate test database |
| `tests/*.spec.ts` | One spec per success criterion in `docs/intent.md` |

## 2. Order of work, in phases

Each phase ends with something that runs and is checked before the next starts. The order is: rules first (they are the riskiest and cheapest to test), then screens, then polish.

**Phase 0: Skeleton.** Root `package.json`, `pyproject.toml`, empty FastAPI app with a health route, empty Vite app, `npm run dev` starting both, `npm test` running three empty test suites, Playwright opening the blank app. Also add the spec coverage check (section 5). *Done when:* `npm run dev` shows a page, and `npm test` passes on all three layers. (R-RUN-1, 2, 4, 6)

**Phase 1: Database, rules and sample data.** Tables, foreign keys, `rules.py`, the seed and `npm run seed`. *Done when:* the database fills itself on a new start, and the rule tests pass. (R-DATA-*, R-REC-*, R-SEED-*, R-RUN-3, 5)

**Phase 2: Records API.** Organizations, contacts, deals and activities with create, read, update, delete, delete-impact counts, required-field errors, and mark done / undo. *Done when:* the API tests pass for every endpoint. (R-DATA-3 to 7, R-TBL-5, R-DET-5, 6)

**Phase 3: Pipeline and dashboard API.** `/pipeline`, `/deals/{id}/move` with ordering and timeline entries, `/dashboard`. *Done when:* the ordering, totals and dashboard figures match hand-calculated values from known data. (R-PIPE-2 to 4, R-DASH-1 to 6)

**Phase 4: Frontend foundation.** Brand tokens, fonts, shell and navigation, API client, formatting helpers, loading and error states. *Done when:* the empty shell matches the mockup's frame and the formatting tests pass. (R-QA-1, 4, section 2.5)

**Phase 5: Tables and forms.** Organizations, contacts and deals: search, sort, status filter, add and edit in a side panel, delete confirmation, empty states. Build organizations first and reuse the same table and form for the other two. *Done when:* each table works against the real backend, including after a refresh. (R-TBL-*)

**Phase 6: Detail pages and timeline.** Organization, contact and deal pages, linked records, the timeline, logging, editing and deleting activities, follow-ups and mark done. *Done when:* an activity logged on a contact or deal appears at the top of its timeline. (R-DET-*)

**Phase 7: Pipeline board.** Columns, cards, totals, late tags, drag between and within columns, optimistic update with rollback, keyboard dragging, add a deal in a column, click to open without triggering on drag. *Done when:* a card dropped in the middle of a column stays there after a refresh. (R-PIPE-*)

**Phase 8: Dashboard.** Summary band, line chart, bar chart, pipeline visual, funnel, follow-ups, recent activity, matching the mockup. *Done when:* marking a deal won or a follow-up done changes the figures without a manual refresh. (R-DASH-*)

**Phase 9: Polish and full check.** Compare every screen with the mockup, contrast and focus states, console clean, then the full manual walkthrough in a real browser (R-QA-5). Update `docs/STATUS.md`. *Done when:* every success criterion in `docs/intent.md` is ticked off.

Phases 2 and 3 (backend) and phase 4 (frontend foundation) don't depend on each other, so they can overlap if work is split. On one track, keep the order above.

## 3. Risk and proof

| Risk | Why it matters | How we deal with it | Proof |
| --- | --- | --- | --- |
| **Card order after a drop** (R-PIPE-2) | Dropping "anywhere in a column" and keeping the place after refresh is the hardest rule. Numbers between neighbours run out of room | Server owns the order. Position is a number placed between neighbours, and the column is renumbered when gaps get too small | Backend tests: drop at top, middle, bottom, empty column, and 50 moves in a row in the same gap. End to end: drop mid-column, refresh, same order |
| **Optimistic move out of step with the server** (R-PIPE-4) | Board shows one thing, database another | Update the board at once, send the move, roll back and show an error on failure, refetch on settle | Frontend test for rollback. End to end: force a failed move and check the card returns |
| **Drag vs click on cards** (R-PIPE-6) | A drag could open the deal page | Use dnd-kit's activation distance so a short press is a click | End to end: click opens the deal, drag does not |
| **Keyboard dragging** (R-PIPE-7) | Often forgotten, hard to retrofit | Use dnd-kit's keyboard sensor from the start | End to end: move a card with the keyboard only |
| **Probability rules** (R-REC-2) | Hand-set probability must survive until the stage changes, and change on both drag and form edit | One function in `rules.py` used by every path | Backend tests for create, drag, form edit, and probability-only edit |
| **Stage-change timeline entries** (R-PIPE-3) | Must appear for Won and Lost and for form edits, not just drags | Create the entry inside the same server step that changes the stage | Backend test per path. End to end: entry visible on deal page and in recent activity |
| **Delete rules** (R-DATA-4 to 6) | Wrong unlinking or leftover rows lose data silently | SQLite foreign keys on, explicit delete-impact counts, same counts used in the dialog | Backend tests with known counts. End to end: dialog text matches the result |
| **Dashboard figures wrong** (R-DASH-6) | Charts look right while numbers are wrong. The funnel is easy to get wrong ("reaches" counts later stages) | Compute on the server in one place, test against a tiny hand-built dataset | Backend tests with expected numbers worked out by hand. End to end: win a deal, check the tiles |
| **Dates drift** (R-SEED-4, R-REC-4) | Late deals and overdue follow-ups depend on today's date, so tests could pass today and fail tomorrow | Seed relative to today. Tests inject a fixed "today" for rules | Backend tests with a fixed date. Seed test checks at least 3 late deals and both overdue and upcoming follow-ups |
| **Test data touching real data** (R-RUN-6) | A test run could wipe the user's database | Separate database file for tests, created fresh each run, path set by an environment variable | A test that fails if the app points at the normal database during a test run |
| **Windows, Mac and Linux differences** (R-RUN-4) | Developed on Windows. Shell syntax, paths and process start-up differ | Only npm scripts and Node tooling in commands, no shell-specific syntax | Run `npm run dev`, `npm test` and `npm run seed` on Windows now. Mac and Linux can't be checked here, so say so in `STATUS.md` |
| **Offline use** (R-RUN-4) | A font or icon loaded from the internet breaks offline | Bundle fonts and icons, no CDN links | End to end: block outside network requests and check the app still loads |
| **Charts that look right but aren't accessible or readable** (R-DASH-7, R-QA-3) | Colour-only meaning, low contrast | Stage names always as text, dataviz skill for chart styling | Contrast check on the final screens, visual check against the mockup |
| **Assumption R-DATA-6** (not confirmed) | Deleting a contact clears it from its deals | Built as written. Isolated in one place so it's easy to change | Confirm with Gal before phase 2 |
| **Tests pass but app is broken** (R-QA-5) | Passing tests aren't enough, per the intent | Final manual walkthrough in a real browser, every screen and action, console open | Phase 9 checklist |

## 4. Proof: the tests

### Unit tests, backend (pytest)

- **Required fields:** each record rejects a missing required field with a message naming the field (R-DATA-3).
- **Lists are fixed:** invalid stage, status or activity type is rejected (R-DATA-7).
- **Delete rules:** deleting an organization keeps and unlinks its contacts and deals; deleting a contact or deal deletes its activities; deleting a contact clears it from deals; delete-impact counts match (R-DATA-4 to 6).
- **Probability:** new deal gets its stage's value; stage change (move or edit) resets it; hand-set value kept until the stage changes (R-REC-1, 2).
- **Lateness and revenue:** open and past close date is late; Won and Lost are never late; expected revenue is value × probability (R-REC-3, 4).
- **Timeline:** every stage change adds "Moved from X to Y", including Won, Lost and form edits; stage-change entries can't be edited (R-PIPE-3).
- **Card order:** move to top, middle, bottom, empty column, within a column, and many moves in one gap; order survives a reload (R-PIPE-2).
- **Pipeline totals:** column and board count, value and expected revenue exclude Won and Lost from the open totals (R-PIPE-4).
- **Dashboard:** every figure checked against a small dataset worked out by hand, including the funnel and the follow-up split (R-DASH-1 to 6).
- **Follow-ups:** mark done and undo (R-DET-6).
- **Seed:** counts and ranges, all statuses and stages present, at least 3 late deals, overdue and upcoming follow-ups, same data on a second run (R-SEED-*).
- **Safety:** tests use their own database file (R-RUN-6).

### Unit tests, frontend (Vitest and Testing Library)

- **Formatting:** money as `$12,400 USD`, dates as `12 Mar 2026`, relative follow-up wording ("Due tomorrow", "3 days overdue").
- **Tables:** sort on heading click and reverse on second click; search narrows visible rows; contacts status filter; empty and no-match messages (R-TBL-1 to 3, 7).
- **Forms:** required fields shown next to the field; value and probability limits; loose email and website checks (R-DATA-3, section 2.6).
- **Board totals:** totals and expected revenue recalculate when a card moves; Won and Lost excluded from open totals (R-PIPE-4).
- **Optimistic move:** a rejected move puts the card back and shows an error.
- **Late tag:** shown on late open deals only.

### End-to-end tests (Playwright, installed Chrome, separate database)

One spec per success criterion in `docs/intent.md`. Every spec also fails if the browser console shows an error (R-QA-2).

1. **Start and land:** app opens on the dashboard with sample data on every screen.
2. **Tables:** in each of Organizations, Contacts and Deals, add, search, sort, edit and delete; refresh and see the change kept; delete dialog states what happens to linked records; deleting an organization leaves its contacts and deals as "No organization"; the reset command restores the sample data.
3. **Filter and links:** contacts status filter; each detail page shows its linked records.
4. **Pipeline:** drag to another column and check stage and probability in the deals list; drop in the middle of a column and in its own column, refresh, order kept; totals change at once; add a deal in a column and check its stage; late deal stands out in the table and on the card; keyboard-only move; click opens a deal, drag does not.
5. **Timeline and follow-ups:** log a note, a call and an email with a follow-up; they appear newest first; stage change entry appears (including Won and Lost); follow-up appears on the dashboard as upcoming or overdue until marked done.
6. **Dashboard figures:** mark a deal Won and check tiles, revenue and deal counts, funnel and pipeline; add and complete a follow-up and check the follow-up list.
7. **Look:** screenshot of each screen compared by eye against the mockup (checked manually, not by pixel comparison, since sample data differs).
8. **Offline and persistence:** app works with outside network blocked; a change survives a backend restart.

### Manual check before calling it done (R-QA-5)

Someone uses the app in a real browser as a salesperson would: every section, every action in `docs/intent.md`, each screen checked by eye, browser console open and empty. The result is written in `docs/STATUS.md`.

## 5. Traceability: every spec ID to a phase

"Build" is the phase where the requirement is delivered. "Proof" is where it is tested. A phase is not finished until every ID in its rows has a passing test.

| ID | Requirement (short) | Build phase | Proof |
| --- | --- | --- | --- |
| R-RUN-1 | `npm run dev` starts both | 0 | e2e start-up, Ph 9 walkthrough |
| R-RUN-2 | `npm test` runs all three layers | 0 | `npm test` itself |
| R-RUN-3 | `npm run seed` resets data | 1 | pytest seed test, e2e reset |
| R-RUN-4 | Same on Mac, Linux, Windows; works offline | 0 (npm scripts only), 4 (bundled fonts) | e2e with network blocked. Windows only tried here |
| R-RUN-5 | New database fills itself | 1 | pytest seed test |
| R-RUN-6 | Tests use their own database | 0 | pytest guard test |
| R-DATA-1 | Changes saved at once | 2 | e2e refresh and restart |
| R-DATA-2 | Money in cents, shown as USD | 1 (storage), 4 (display) | Vitest formatting |
| R-DATA-3 | Required fields, server and form | 2 (server), 5 (form) | pytest, Vitest forms |
| R-DATA-4 | Delete org keeps contacts and deals | 2 | pytest, e2e |
| R-DATA-5 | Delete contact or deal deletes activities | 2 | pytest, e2e |
| R-DATA-6 | Delete contact clears it from deals (unconfirmed) | 2 | pytest |
| R-DATA-7 | Fixed stage, status and type lists | 1 | pytest |
| R-REC-1 | Stage probabilities | 1 | pytest |
| R-REC-2 | Probability on stage change, hand-set kept | 1 (rule), 2 (form edit), 3 (drag) | pytest |
| R-REC-3 | Expected revenue, open deals | 1 | pytest |
| R-REC-4 | Late deal definition | 1 | pytest with fixed date |
| R-TBL-1 | Search, sort, Add, edit, delete | 5 | Vitest, e2e |
| R-TBL-2 | Search as you type | 5 | Vitest |
| R-TBL-3 | Contacts status filter | 5 | Vitest, e2e |
| R-TBL-4 | Add and edit in side panel, validated | 5 | Vitest, e2e |
| R-TBL-5 | Delete confirmation with counts | 2 (counts), 5 (dialog) | pytest, e2e |
| R-TBL-6 | Deals columns, Late tag | 5 | Vitest, e2e |
| R-TBL-7 | Empty and no-match states | 5 | Vitest |
| R-DET-1 | Organization page | 6 | e2e |
| R-DET-2 | Contact page | 6 | e2e |
| R-DET-3 | Deal page | 6 | e2e |
| R-DET-4 | Timeline newest first | 3 (stage entries), 6 (display) | pytest, e2e |
| R-DET-5 | Log, edit, delete activity | 2 (API), 6 (UI) | pytest, e2e |
| R-DET-6 | Mark done and undo | 2 (API), 6 (UI) | pytest, e2e |
| R-PIPE-1 | Columns and cards | 3 (data), 7 (UI) | e2e |
| R-PIPE-2 | Drag between and within columns, order kept | 3 (server), 7 (UI) | pytest ordering, e2e refresh |
| R-PIPE-3 | Stage-change timeline entries | 3 | pytest, e2e |
| R-PIPE-4 | Live totals, rollback on failure | 3 (totals), 7 (optimistic UI) | Vitest, e2e |
| R-PIPE-5 | Add deal in a column | 7 | e2e |
| R-PIPE-6 | Click opens, drag doesn't | 7 | e2e |
| R-PIPE-7 | Keyboard dragging | 7 | e2e |
| R-DASH-1 | Won by month, line and bar | 3 (data), 8 (charts) | pytest, e2e |
| R-DASH-2 | Open pipeline and visual | 3, 8 | pytest, e2e |
| R-DASH-3 | Funnel | 3, 8 | pytest with hand-worked numbers |
| R-DASH-4 | Recent activity | 3, 8 | e2e |
| R-DASH-5 | Follow-ups, overdue and upcoming | 3, 8 | pytest, e2e |
| R-DASH-6 | Figures match data and update | 3, 8 | pytest, e2e win-a-deal test |
| R-DASH-7 | Line, bar, pipeline visual, readable | 8 | Visual check, Ph 9 |
| R-SEED-1 | Sample data sizes | 1 | pytest |
| R-SEED-2 | Won/Lost spread, 3+ late deals | 1 | pytest |
| R-SEED-3 | Follow-ups: soon, overdue, done | 1 | pytest |
| R-SEED-4 | Dates relative to seed day | 1 | pytest |
| R-SEED-5 | Same data each time | 1 | pytest |
| R-QA-1 | Light mode, 1024 px and up | 4 (built in 5 to 8) | Visual check, Ph 9 |
| R-QA-2 | No console errors | 9 (checked in every e2e spec) | e2e |
| R-QA-3 | Contrast and keyboard focus | 4 (built in 5 to 8) | Contrast check, Ph 9 |
| R-QA-4 | Loading and error states | 4 | Vitest |
| R-QA-5 | Full manual walkthrough | 9 | Walkthrough recorded in `docs/STATUS.md` |

That is 54 IDs. R-RUN-4 can only be checked on Windows from this machine. R-DASH-7 and R-QA-1 to R-QA-3 need a person to look at the screens, so they can't be fully automated.

### How we make sure none is missed

1. **Name tests after IDs.** Each test name contains the ID it proves, for example `R-REC-2`, so a search for an ID finds its tests.
2. **Coverage check.** A small script reads every `R-...` ID in `docs/specs.md` and fails if an automated ID has no test naming it. It runs as part of `npm test` (planned file: `scripts/check-spec-coverage`, added in phase 0 and tightened as phases land). The IDs that need a person to look are listed in the script as manual, and must be ticked in `docs/STATUS.md`.
3. **Phase gate.** At the end of each phase, mark its IDs as done in `docs/STATUS.md`. The phase is not finished until each of them has a passing test.
4. **Final sweep.** In phase 9, compare this table with `docs/STATUS.md`. Every one of the 54 IDs must be ticked, and any new ID added to `specs.md` later must be added here first.

## 6. Open points to settle before building

- Confirm R-DATA-6 (deleted contact is cleared from its deals, deals stay).
- Mac and Linux can't be tested from this Windows machine. Commands are kept to npm scripts to reduce the risk, and `STATUS.md` will say which systems were actually tried.
