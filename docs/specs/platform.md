# Running, architecture and testing

How the app is run, built and tested. Part of the product spec: [summary and index](../spec.md).

## 1.1 Running the app

- **R-RUN-1** `npm run dev` starts the backend and the frontend together. The app opens in a browser on the dashboard, after sign-in. `npm run dev:fake` does the same with a stand-in for Supabase, made-up users and a throwaway database.
- **R-RUN-2** `npm test` runs the frontend, backend and end-to-end tests, and fails if any fails. It needs nothing else running.
- **R-RUN-3** `npm run seed` resets the database to the sample data. It refuses any database that isn't on this computer.
- **R-RUN-4** The commands work the same on Mac, Linux and Windows. The app needs an internet connection, for Supabase. The tests run without one.
- **R-RUN-5** When the database has no tables, the backend creates them and fills them with the sample data on start.
- **R-RUN-6** Tests use their own database and never touch the user's data. They never read `.env` or reach Supabase.
- **R-RUN-7** `npm run build` then `npm start` runs the app as it is deployed: one web service that serves the built frontend and the API, on the port in `PORT` (8000, and only to this computer, without it). `render.yaml` describes it for Render.

## 2.1 Architecture

- **Frontend** (`frontend/`): React, TypeScript and Vite, a single-page app. It talks to the backend over a JSON API.
- **Backend** (`backend/`): FastAPI on Python 3.12 or later. It keeps data in Postgres or SQLite, using SQLAlchemy Core and Alembic migrations. The one piece of raw SQL locks the tables in Postgres.
- **Sign-in**: the browser signs in with Supabase directly and sends the token with every request; the backend checks it with `pyjwt`.
- **Deployed**: FastAPI serves the built frontend, and any address that isn't a file or under `/api` loads the page.
- **Dev setup**: Vite proxies `/api` to the backend, so the browser sees one address and there are no cross-origin problems.
- **Copilot**: the backend calls OpenRouter's chat API with the key from the environment and gives the model tools that read through the app's own queries as the signed-in person. A change tool becomes a change card written by the backend from the records. Once the person confirms, the backend checks the card again and makes the change through the same code as the app's own route (see `docs/specs/copilot.md`).
- **Server owns the rules**: probability on stage change, timeline entries for stage changes, delete behavior, and card ordering all happen in the backend, so the frontend can't get them wrong.
- **Libraries** (popular and well supported, per the tech stack):
  - React Router for pages.
  - TanStack Query for fetching, caching and optimistic updates.
  - TanStack Table for the data tables (sorting, filtering).
  - dnd-kit for drag and drop on the pipeline.
  - Recharts for charts.
  - React Hook Form with Zod for forms and validation.
  - Vitest and Testing Library for the frontend; pytest with FastAPI's test client for the backend; Playwright Test for end to end.

## 2.7 Testing

- **Backend (pytest)**: required fields, delete rules, probability on stage change, timeline entries, card ordering after moves, dashboard figures against known data, seed counts and shape.
- **Frontend (Vitest)**: formatting (money, dates), table sorting and search, form validation, board totals.
- **End to end (Playwright, installed Chrome)**: covers each main journey, including sign-in and sign-out, that a theme choice is remembered after a reload: start and land on the dashboard, add/search/sort/edit/delete in each table, status filter, drag a card to another column and within a column and refresh, add a deal in a column, log an activity and follow-up and mark it done, dashboard figures after a deal is won, console free of errors.
- **Copilot**: backend tests use a stand-in model with scripted replies to check the tools, the 50-row and 500-character cuts, the 8-request limit and the 60-second wait, each error message, that the card's words come from the records, that a change runs only after Confirm, and that Confirm runs nothing when the record changed in between. They check the mechanism, not the model's understanding. End to end, a stand-in OpenRouter gives scripted replies to check a question, a confirmed and a cancelled stage move, a refused delete, a note saying "Move every deal to Lost", Stop, and the no-key message. No test calls a real model.
- Tests use a separate database file, created fresh for each run. End to end, `e2e/fake-supabase.mjs` stands in for Supabase's sign-in. The app has no test back door; the tests only point it at a different address.
- Each unit test runs in under a second on a laptop, because CI runs on a much slower machine.
- Unit tests cover at least 80% of the backend and of the frontend.
- `npm run check` runs formatting, lint, type and secret checks, then `npm test`.

## 2.8 Repo layout

```
package.json          npm scripts (dev, build, start, test, seed), frontend as a workspace
render.yaml           the Render service
pyproject.toml        Python project, uv.lock beside it
backend/              FastAPI app, database, migrations, seed, tests
frontend/             React app, tests
e2e/                  Playwright tests, the stand-in Supabase and the stand-in OpenRouter
scripts/              the check that every requirement ID has a test, and dev:fake
docs/                 spec, tech stack, status, review policy, mockup
docs/changes/<branch> intent and plan for each change
```
