# Running, architecture and testing

How the app is run, built and tested. Part of the product spec: [summary and index](../spec.md).

## 1.1 Running the app

- **R-RUN-1** `npm run dev` starts the backend and the frontend together. The app opens in a browser on the dashboard.
- **R-RUN-2** `npm test` runs the frontend, backend and end-to-end tests, and fails if any fails. It needs nothing else running.
- **R-RUN-3** `npm run seed` resets the database to the sample data.
- **R-RUN-4** The commands work the same on Mac, Linux and Windows. The app needs no internet connection once installed.
- **R-RUN-5** When the database file is new, the backend fills it with the sample data on start.
- **R-RUN-6** Tests use their own database and never touch the user's data.

## 2.1 Architecture

- **Frontend** (`frontend/`): React, TypeScript and Vite, a single-page app. It talks to the backend over a JSON API.
- **Backend** (`backend/`): FastAPI on Python 3.12 or later. It keeps data in a SQLite file, using SQLAlchemy Core and no raw SQL.
- **Dev setup**: Vite proxies `/api` to the backend, so the browser sees one address and there are no cross-origin problems.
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
- **End to end (Playwright, installed Chrome)**: covers each main journey, including that the dark mode toggle works and is remembered after a reload: start and land on the dashboard, add/search/sort/edit/delete in each table, status filter, drag a card to another column and within a column and refresh, add a deal in a column, log an activity and follow-up and mark it done, dashboard figures after a deal is won, console free of errors.
- Tests use a separate database file, created fresh for each run.
- Unit tests cover at least 80% of the backend and of the frontend.
- `npm run check` runs formatting, lint, type and secret checks, then `npm test`.

## 2.8 Repo layout

```
package.json          npm scripts (dev, test, seed), frontend as a workspace
pyproject.toml        Python project, uv.lock beside it
backend/              FastAPI app, database, seed, tests
frontend/             React app, tests
e2e/                  Playwright tests
scripts/              the check that every requirement ID has a test
docs/                 spec, tech stack, status, review policy, mockup
docs/changes/<branch> intent and plan for each change
```
