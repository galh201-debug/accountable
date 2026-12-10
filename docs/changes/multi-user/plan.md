# Plan: sign-in, search and a user menu

How to build what `intent.md` asks for. Agreed with Gal while planning:

- "Added by" and "Last changed by" show on the organization, contact and deal pages. "Added by" shows on every activity, including the dashboard lists. Tables and pipeline cards don't change.
- The theme starts as Light. System is something you choose.
- Approved: the four new packages (`psycopg`, `alembic`, `pyjwt`, `@supabase/supabase-js`), and one line of raw SQL to lock the tables. Deleting files still needs a yes at the time.

## Files that change

Six parts. Each file belongs to one part only, so each part can go to its own agent. Parts 3 and 4 only create or edit their own files. Parts 1 and 2 make the one-line hook-ups for them.

### What the parts agree on first

Settled before anyone starts, so the parts can be built side by side.

| Item | Agreement |
| --- | --- |
| Public addresses | `GET /api/health`, and `GET /api/config`, which returns `supabase_url` and `supabase_publishable_key`. Everything else under `/api` answers 401 ("not signed in") without a valid token (the signed pass Supabase gives you at sign-in). |
| Who am I | `GET /api/me` returns `{ name, email }`. `name` is the full name, or the email when there is none. |
| Who did it | Organization, contact, deal and activity replies gain `created_by_name` and `updated_by_name`. The server fills in "Sample data" when no person is recorded. |
| Search | `GET /api/search?q=` returns `{ organizations, contacts, deals }`, each a list of `{ id, name }`, at most 8, sorted by name. A blank `q` returns empty lists. |
| For the user menu | `useSession()`, from part 2, gives `{ name, email, signOut }`. |
| Requirement IDs | `R-AUTH-*` (sign-in), `R-WHO-*` (who added it), `R-SRCH-*` (search), `R-MENU-*` (user menu). `R-DARK-1` and `R-DARK-2` are rewritten for the menu. |

### Part 1: backend and database

- `backend/app/settings.py` (new): reads `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, from `.env` or the environment. It never reads `.env` during tests, and the environment wins over the file.
- `backend/app/auth.py` (new): checks the token's signature, expiry and audience, and takes the user from it.
- `backend/app/people.py` (new): keeps a `people` table (user id, email, full name), updated from the token.
- `backend/app/db.py`: Postgres or SQLite from one setting. Adds `people`, and `created_by` and `updated_by` on the four record tables. Makes `value_cents` a 64-bit number.
- `backend/migrations/` (new): migrations (versioned database changes). The first is today's tables, the second adds the above and locks the tables in Postgres (see Risks).
- `backend/app/main.py`: requires sign-in on all other routes, runs migrations at start, seeds a database that had no tables, serves the built frontend, turns off the public `/docs` pages. In phase 2 it also adds the search route.
- `backend/app/serve.py` (new): starts the app on the port Render gives it.
- `backend/app/deps.py`, `queries.py`, `seed.py`, `cli_seed.py`: the current user, the names in replies, sample records with no person, and `seed` refusing any database that isn't on this computer.
- `backend/app/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py`: record who added and who changed.
- `pyproject.toml`, `uv.lock`
- `backend/tests/`: `conftest.py`, `test_auth.py`, `test_who.py`, `test_database.py`, `test_serve.py` (the last four new), and the existing tests except `test_search.py`.

New dependencies, added with `uv add`:

| Package | Why |
| --- | --- |
| `psycopg[binary]` | The driver that lets SQLAlchemy talk to Postgres. There is no way without one. |
| `alembic` | Migrations. The app can only create missing tables today; it can't add a column to an existing one. It's SQLAlchemy's own tool. |
| `pyjwt[crypto]` | Checks tokens on our server. The alternative, asking Supabase on every request, needs no package but makes every screen slower. |

### Part 2: frontend sign-in and "added by"

- `frontend/src/auth/` (new): the Supabase connection, the sign-in screen, the gate that shows it to anyone signed out, `useSession()`, styles and tests.
- `frontend/src/App.tsx`, `main.tsx`, `App.test.tsx`
- `frontend/src/api/client.ts` and `types.ts`: send the token with every request, go back to sign-in on a 401, add the name fields.
- `frontend/src/components/Shell.tsx`: the top bar. Phase 2 puts the search box in it. Phase 3 replaces the dark mode button with the user menu.
- `frontend/src/components/Timeline.tsx`, `features/records/DetailPages.tsx`, `features/dashboard/DashboardPage.tsx`: show the names.
- `frontend/src/styles/app.css`
- `frontend/src/test/` and the existing tests for the files above.
- `frontend/package.json`, `package-lock.json`

New dependency: `@supabase/supabase-js`, Supabase's own library. It keeps you signed in and renews the token. Writing that ourselves is the kind of code `TECH_STACK.md` says not to hand-roll.

### Part 3: search

All new files.

- `backend/app/routers/search.py`, `backend/tests/test_search.py`
- `frontend/src/features/search/`: `SearchBox.tsx`, `useSearch.ts`, `search.css`, `search.test.tsx`
- `e2e/tests/search.spec.ts`

### Part 4: user menu

- New: `frontend/src/components/UserMenu.tsx`, `userMenu.css`, `userMenu.test.tsx`, `frontend/src/lib/initials.ts` and its test, `e2e/tests/menu.spec.ts`
- Changed: `frontend/src/lib/theme.ts`, `theme.test.ts`, `frontend/index.html`, `frontend/src/components/Icon.tsx`, `e2e/tests/darkmode.spec.ts`
- Deleted, **only after Gal says yes**: `frontend/src/components/ThemeToggle.tsx`, `themeToggle.test.tsx`

### Part 5: test sign-in, running and deploy

- `e2e/fake-supabase.mjs` (new): a small stand-in for Supabase's sign-in, with made-up users and a key created at each start. The app itself has no test back door; tests only point it at a different address.
- `e2e/playwright.config.ts`, `global-setup.ts`, `tests/fixtures.ts`: start the stand-in, blank out any real settings, sign in before each test.
- `e2e/tests/signin.spec.ts`, `who.spec.ts` (new) and the existing specs not listed in part 4.
- `package.json`: `build`, `start` (what Render runs) and `dev:fake` (the app with the stand-in and a throwaway database, for ui-check).
- `scripts/dev-fake.mjs` (new)
- `.claude/agents/ui-check.md`: use `dev:fake` and sign in with a made-up user.
- `render.yaml` (new), `.env.example` (new, names only, no values)

### Part 6: documents

- `docs/spec.md`, `docs/specs/` (new `sign-in.md` and `search.md`; update `data.md`, `platform.md`, `look-and-quality.md`, `activities.md` and the three record files)
- `docs/STATUS.md`, `docs/TECH_STACK.md`

## Order of work

Each phase ends with `npm run check` passing. Spec lines and the tests that name them land in the same phase, because the spec check fails if either is missing.

### Before phase 1: Gal, in Supabase's dashboard and `.env`

1. Turn **off** "Allow new users to sign up".
2. Check that the project signs tokens with an asymmetric key (a private key signs, a public key checks). The plan depends on it.
3. Put the three settings in `.env`. For `DATABASE_URL`, use the **session pooler** connection string (Supabase's shared entry point, which Render can reach).
4. Add the people. Set each full name with a short snippet in the SQL editor, which we'll provide. As far as we know, the "Add user" form has no name box.

### Phase 1: sign-in and the database

1. Parts 1, 2 and 5 start together, from the agreements above.
2. Part 1 order: settings and database, migrations, token check, who added it, serving the built app.
3. Part 2 order: sign-in screen, token on requests, names on screen.
4. Part 5 order: stand-in Supabase, update the existing end-to-end tests, `build` and `start`, `render.yaml`.
5. Bring every existing test under one second.
6. Run the built app on this computer against Supabase (success criterion 6). This comes early so that Postgres problems show before more is built on top.
7. Part 6 documents sign-in, data and running.

Until phase 3 there is no sign-out button.

### Phase 2: search

1. Part 3 builds the route and the box.
2. Part 1 adds the route in `main.py`; part 2 puts the box in `Shell.tsx`.
3. Part 6 documents search.

### Phase 3: the user menu

1. Part 4 builds the menu: initials, theme (Light, Dark, System), sign out. It sits at the bottom of the left rail, where the mockup has the initials.
2. Part 2 swaps it in for the dark mode button and removes the old button's styles.
3. Part 6 documents the menu.
4. Run `ui-check` with `dev:fake`, then review, then follow `docs/IMPROVE.md`.
5. Deploy to Render, after Gal approves the push and enters the settings there. Sign in at the onrender.com address.

## Risks

Most serious first.

| Risk | What we do about it |
| --- | --- |
| **The data is readable around our app.** Supabase offers its own web access to every table, and the publishable key in the browser opens it. | A migration turns on row level security (Postgres refuses outside access to each table) on every table, with no access rules. Our server connects as the table owner and is unaffected. This needs one line of raw SQL, an exception to the "no raw SQL" rule. Also turn off Supabase's Data API in the dashboard. Check both by hand. |
| **Strangers can create accounts**, even with no sign-up page, by calling Supabase directly. | Step 1 before phase 1. Check by hand that a sign-up attempt is refused. |
| **Tests pass on SQLite but the app breaks on Postgres.** | Run against Supabase at the end of phase 1. Fix known differences up front: large deal values (above about $21 million overflows a 32-bit number), and case in search (SQLite only lowercases English letters, so the app gives it a proper lowercase function). |
| **A test or `seed` reaches Supabase.** | Tests never read `.env` and blank out the settings. `seed` refuses any database that isn't local. Tests cover both. |
| **Migrating the existing local file** `data/accountable.db`, which has tables but no migration history. | The first migration is marked as already done for such a file. Back the file up before first run. Records already in it will show "Sample data", including any typed by hand, because nobody is recorded for them. |
| **A removed person keeps access for up to an hour**, until their token expires. Signing out on one device is similar. | Accept for a small team. |
| **Two parallel requests record the same new person** and one fails. | Write the person with "insert or update" in one step. |
| **The one-second limit.** Today two backend tests take about 1.5 s (50 card moves each) and one frontend test just over 1 s, measured without coverage. Migrations and sign-in add time. | Fewer moves, enough to still force renumbering. Tests copy one ready-built database instead of migrating each time. Split or trim the slow frontend test. |
| **Render's free plan sleeps** when idle, so the first visit can take about a minute. A free Supabase project pauses after a week unused. | Accept, and note it in `STATUS.md`. |
| **The Render build fails** on something this computer has: Node and uv together, or the git hook installer that runs on `npm ci`. | `start` and `build` are the same commands here and on Render. Check the first deploy log. |
| **The app feels slow** if Render and Supabase are far apart. | Put the Render service in the same region as the Supabase project. |
| **Two people edit at once.** The last save wins. | Accept. Out of scope. |

## Proof

### Unit tests, backend (pytest)

| Test file | Shows |
| --- | --- |
| `test_auth.py` | Every API route refuses with no token, a bad signature, an expired token or the wrong audience (the list of routes is read from the app, so a new one can't be missed). Only health and config are public. A user sent in the request body is ignored. `/api/me` gives the name, or the email without one. |
| `test_who.py` | Create, edit, drag, log, mark done and stage-change entries record the right person. A second person's edit changes "last changed" only. Sample records say "Sample data". A name changed in Supabase shows on old records. |
| `test_database.py` | Which database is chosen. `seed` refuses a Supabase address. An empty database is seeded once, and not again after records are deleted. Migrations give the same tables as the code, and upgrade an old local file without losing data. For Postgres: tables are locked and money is 64-bit. |
| `test_serve.py` | The built app is served, page addresses load it, unknown `/api` paths still give 404, `/docs` is off. |
| `test_search.py` | Part of a name, in any case, including accented letters, finds each of the three. `%` and `_` are plain characters. Blank gives nothing. At most 8. Signed out is refused. |
| Existing tests | Still pass, signed in. |

### Unit tests, frontend (Vitest)

| Test file | Shows |
| --- | --- |
| `auth.test.tsx` | Signed out, every address shows sign-in. A wrong password shows a message. A 401 returns to sign-in. Signing out clears the loaded data. |
| `details`, `timeline`, `dashboard` tests | The names appear. |
| `search.test.tsx` | Results grouped by type, picking one opens its page, "No matches", arrows, Enter and Escape work. |
| `userMenu.test.tsx`, `initials`, `theme` tests | Opens from the keyboard, three theme choices, remembered, System follows the device while open, Light by default, initials from name or email, sign out. |

### End to end (Playwright, stand-in Supabase)

| Spec | Journey |
| --- | --- |
| `signin.spec.ts` | Signed out, each page shows sign-in and the API refuses. Sign in, still signed in after a reload, sign out. |
| `who.spec.ts` | One person adds a record, another edits it, and both names show. An activity shows its author. |
| `search.spec.ts` | Find an organization, a contact and a deal by part of a name in the wrong case, and open each. |
| `menu.spec.ts`, `darkmode.spec.ts` | Pick Dark and reload. Pick System and flip the device setting. No white flash on reload. |
| Existing specs | Everything works as before, signed in, with no console errors and with outside network blocked. |

### Success criteria

| Criterion | Proof |
| --- | --- |
| 1. Check passes, never touches Supabase | `npm run check` with and without the settings in `.env`; CI green with no secrets |
| 2. Signed out refused, signed in works | `test_auth.py`, `signin.spec.ts`, existing specs |
| 3. Who added it | `test_who.py`, `who.spec.ts` |
| 4. Search | `test_search.py`, `search.spec.ts` |
| 5. Theme | `theme` tests, `menu.spec.ts` |
| 6. Runs as Render runs it | By hand: `build`, `start`, sign in against Supabase, add a record, restart, it's still there |

### Also by hand

- Every unit test under a second: `uv run pytest --durations=10`, and Vitest's per-test times, both with coverage on.
- With only the publishable key, reading a table directly and signing up are both refused.
- On the deployed address: sign in, search, change the theme, sign out.
