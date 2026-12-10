This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in Postgres on Supabase (`psycopg`), or in a local SQLite file when no database address is set, using SQLAlchemy Core with no raw SQL. Alembic holds the migrations, and a new database is filled with the sample data.

Supabase Auth provides sign-in: `@supabase/supabase-js` in the browser, `pyjwt` on the server to check tokens.

The one exception to "no raw SQL" is the line that locks each table in Postgres (row level security), in the migrations. A new table needs it too.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

The app is deployed to Render as one web service (`render.yaml`): `npm run build`, then `npm start`.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm run dev:fake` does the same with a stand-in Supabase and a throwaway database
- `npm run build` and `npm start` run the app as it is deployed
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets a local database to the sample data

Code is checked by Prettier and ESLint (frontend), ruff and ty (backend), tsc and gitleaks, all run by `npm run check`. No function may have a cyclomatic complexity over 15. gitleaks is not an npm or Python package, so install it separately (`winget install Gitleaks.Gitleaks` or `brew install gitleaks`). lefthook runs the quick checks before each commit.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
