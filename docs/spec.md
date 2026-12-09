# Accountable: product spec

This describes the whole product as it stands today: what it is for, what it does and how it is built. A change that alters behavior updates this file. The stack is in `docs/TECH_STACK.md`, progress and open checks are in `docs/STATUS.md`, and the look follows the brand skill in `.claude/skills/brand`, which takes priority over general design guidance.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Product

Accountable is a business management system: a sales CRM that is meant to grow into a full Business OS, including ERP. Today it is a sales CRM for one salesperson, running on their own computer, with no other systems involved. It has five sections: Dashboard, Organizations, Contacts, Deals and Pipeline, in a light mode and a dark mode. It should feel sharp, modern and professional.

It is also a course project and a learning exercise: the goal is a polished app that can be demoed and that its owner, a product manager, understands well enough to explain. It is not yet a tool to run a real business on, so data safety beyond saving changes locally is not a goal.

## 1. Requirements

Each requirement has an ID so tests and `docs/STATUS.md` can refer to it.

### 1.1 Running the app

- **R-RUN-1** `npm run dev` starts the backend and the frontend together. The app opens in a browser on the dashboard.
- **R-RUN-2** `npm test` runs the frontend, backend and end-to-end tests, and fails if any fails. It needs nothing else running.
- **R-RUN-3** `npm run seed` resets the database to the sample data.
- **R-RUN-4** The commands work the same on Mac, Linux and Windows. The app needs no internet connection once installed.
- **R-RUN-5** When the database file is new, the backend fills it with the sample data on start.
- **R-RUN-6** Tests use their own database and never touch the user's data.

### 1.2 Data

- **R-DATA-1** Every change is saved to the local SQLite database straight away, so it survives a browser refresh and an app restart.
- **R-DATA-2** Money is US dollars only. Values are stored as whole cents (integers) and shown with the currency, for example `$12,400 USD`.
- **R-DATA-3** Required when creating:
  - Organization: name.
  - Contact: name and status.
  - Deal: name, stage and value.
  - Activity: type, and the contact or deal it relates to.

  Everything else is optional. The server rejects a missing required field with a clear message, and the form shows it next to the field.
- **R-DATA-4** Deleting an organization keeps its contacts and deals. They become unlinked, show "No organization" and can be linked to another organization later.
- **R-DATA-5** Deleting a contact or a deal also deletes its activities. Stage-change entries belong to the deal: deleting its main contact keeps them, unlinked from the contact.
- **R-DATA-6** Deleting a contact clears it as the main contact of any deal. The deal stays. (Assumed, not yet confirmed by Gal.)
- **R-DATA-7** A deal's stage is one of New, Qualified, Proposal, Negotiation, Won, Lost. A contact's status is one of lead, qualified, customer. An activity's type is one of note, call, email. These lists are fixed.

### 1.3 Records

| Record | Fields |
| --- | --- |
| Organization | name*, website, industry, notes |
| Contact | name*, email, phone, job title, organization, status* |
| Deal | name*, organization, main contact, stage*, value*, probability, close date, position in its stage |
| Activity | type*, contact or deal*, description, happened at, follow-up date, done |

\* required. An organization has many contacts and many deals. An activity belongs to a contact, a deal, or both.

- **R-REC-1** Stage probabilities: New 5%, Qualified 20%, Proposal 40%, Negotiation 70%, Won 100%, Lost 0%.
- **R-REC-2** A new deal starts with its stage's probability. When a deal changes stage, by drag or by edit, it takes the new stage's probability. A probability set by hand stays until the stage next changes.
- A deal moved to Won with no close date, or a future one, gets today's date. A Won deal never has a future close date, also when only the date is edited.
- **R-REC-3** Expected revenue of a deal is value × probability. Open deals are those not in Won or Lost.
- **R-REC-4** A deal is late when it is open and its close date is before today.

### 1.4 Tables (Organizations, Contacts, Deals)

- **R-TBL-1** Each table has a search box, columns sortable by clicking the heading (click again to reverse), an "Add" button, and edit and delete on every row.
- **R-TBL-2** Search matches any visible text column and updates as the user types.
- **R-TBL-3** Contacts have a status filter (All, Lead, Qualified, Customer).
- **R-TBL-4** Adding and editing happen in a form in a side panel. The form validates before saving.
- **R-TBL-5** Delete opens a confirmation. It says what will happen to linked records with the counts, for example "3 contacts and 2 deals will be kept and unlinked" or "4 activities will be deleted".
- **R-TBL-6** Deals table columns: name, organization, main contact, stage, value, probability, expected close date. Late deals are marked with a Raspberry date and a "Late" tag.
- **R-TBL-7** Empty tables and searches with no matches show a short message and, for empty tables, the Add button.

### 1.5 Detail pages

- **R-DET-1** Organization page: its details, its contacts and its deals, each linking to its own page.
- **R-DET-2** Contact page: details, its organization, its deals, and a timeline of everything that happened with it.
- **R-DET-3** Deal page: details, its organization and main contact, and its timeline.
- **R-DET-4** A timeline is newest first. It holds activities and automatic stage-change entries.
- **R-DET-5** From a contact or deal page the user can log an activity (type, description, when it happened, optional follow-up date) and edit or delete any logged activity. Stage-change entries can't be edited, completed or deleted on their own.
- An activity logged on a deal is also linked to the deal's main contact, so it shows on both timelines.
- **R-DET-6** An activity with a follow-up date shows it, with a "Mark done" action. Marking done can be undone.

### 1.6 Pipeline

- **R-PIPE-1** One column per stage, in order: New, Qualified, Proposal, Negotiation, Won, Lost. Each card shows deal name, organization, value, probability and close date, and a Late tag when it applies.
- **R-PIPE-2** Dragging a card to another column changes the deal's stage (and probability, per R-REC-2). Dragging within a column changes its place. A card can be dropped anywhere in a column and stays where it was dropped, including after a refresh.
- **R-PIPE-3** Every stage change creates a timeline entry such as "Moved from Proposal to Negotiation". This includes Won and Lost, and changes made from the deal form.
- **R-PIPE-4** The board header shows total value, expected revenue and count of open deals, and the open value split by stage. Each column header shows its deal count, value and expected revenue. These update the moment a card moves, before the server replies. If the server rejects the move, the card goes back and an error is shown.
- **R-PIPE-5** Each column has an "Add deal" button. The new deal starts at that column's stage.
- **R-PIPE-6** Clicking a card, or pressing Enter on it, opens the deal's page. Dragging must not trigger the click.
- **R-PIPE-7** Dragging works with the mouse and from the keyboard (Space picks up and drops, arrow keys move, Escape cancels).

### 1.7 Dashboard

- **R-DASH-1** Deals won and revenue won by month, for the last 12 months (line chart for revenue won; bar chart for deals won).
- **R-DASH-2** Open pipeline: total value and expected revenue, and a visual of the pipeline by stage.
- **R-DASH-3** Sales funnel: the value of deals that reach each stage (a deal in Negotiation counts toward New, Qualified, Proposal and Negotiation; a Won deal counts toward all of those and Won). Lost deals are left out, since how far they got is not recorded.
- **R-DASH-4** Recent activity: the latest 10 activities and stage changes, newest first, each linking to its record.
- **R-DASH-5** Follow-ups: activities with a follow-up date that are not done, split into overdue and upcoming, each with a "Mark done" action.
- **R-DASH-6** Every figure matches the data and updates after a deal is won or a follow-up is added or completed.
- **R-DASH-7** Has at least a line chart, a bar chart and a pipeline visual. Charts have hover details, labelled axes and readable values.

### 1.8 Sample data

- **R-SEED-1** About 12 organizations across at least 6 industries, 30 to 40 contacts at every status, 25 to 35 deals at every stage, and 40 to 60 activities.
- **R-SEED-2** Won and Lost deals spread over the past 12 months. Open deals expected to close over the next 3 months. At least 3 late deals.
- **R-SEED-3** Follow-ups: some due in the next days, some overdue, some done.
- **R-SEED-4** Dates are generated relative to the day of seeding, so the dashboard looks current whenever it is seeded.
- **R-SEED-5** Seeding gives the same data each time, apart from the shift in dates.

### 1.9 Quality

- **R-QA-1** Light and dark mode (see 1.10 below for dark mode), designed for laptop and desktop screens (1280 px wide and up; usable at 1024 px).
- **R-QA-2** No errors in the browser console during normal use.
- **R-QA-3** Text contrast meets WCAG AA in dark mode, and in light mode apart from the gap listed in section 3. Every control works from the keyboard and has a visible focus state.
- **R-QA-4** Pages show a loading state and a clear error message if the backend can't be reached.
- **R-QA-5** Before a version is called done, it is used end to end in a real browser, every section and action, each screen checked by eye, in both modes.

### 1.10 Dark mode

- **R-DARK-1** Every page has a toggle at the bottom of the left rail, above the Accountable name. It switches between light and dark mode at once, without a reload. It has a text label for screen readers and works from the keyboard.
- **R-DARK-2** Light mode is the default. The choice is saved in the browser (local storage) and used on the next visit and after a reload. Nothing is sent to the backend or stored in the database.
- **R-DARK-3** Every section and screen follows the mode: tables, detail pages, pipeline, dashboard, charts, side panels, dialogs, forms, error and empty messages.
- **R-DARK-4** Text, icons and controls in dark mode meet WCAG AA. Where a brand color fails on its background, dark mode uses an adjusted shade of the same hue.
- **R-DARK-5** Light mode looks exactly as before, apart from the toggle.

### 1.11 Not in the product today

Sign-in and users, phone layouts, following the device's own dark mode setting, AI features, email, calendar or phone integrations, other currencies, reports beyond the dashboard, tags and custom fields, editing the stages, importing and exporting, a global search across records. Nor can people other than the user of this computer reach the app.

## 2. Design

### 2.1 Architecture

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

### 2.2 Database

All tables have an integer `id`, `created_at` and `updated_at`.

| Table | Columns | Notes |
| --- | --- | --- |
| `organizations` | name, website, industry, notes | |
| `contacts` | name, email, phone, job_title, status, organization_id | `organization_id` nullable, set to null when the organization is deleted |
| `deals` | name, organization_id, contact_id, stage, value_cents, probability, close_date, position | `organization_id` and `contact_id` nullable; `probability` is 0 to 100; `position` orders deals inside a stage |
| `activities` | type, contact_id, deal_id, description, occurred_at, follow_up_date, done, kind | `kind` is `manual` or `stage_change`; at least one of `contact_id` and `deal_id` is set; deleted with its contact or deal |

- Foreign keys are switched on in SQLite so the delete rules hold.
- Stage-change entries are rows in `activities` with `kind = stage_change`, linked to the deal and its main contact. Their description reads "Moved from Proposal to Negotiation". They have no follow-up and can't be edited. They are deleted only along with the deal.
- Card order: `position` is a number per stage. Moving a card sets it to between its new neighbours, and the column is renumbered when gaps get too small. This lets a card stay wherever it was dropped.
- Dates are stored as ISO dates and timestamps. "Today" for lateness and follow-ups is the user's local date.

### 2.3 API

JSON under `/api`. Errors use one shape, `{ "detail": "message", "fields": { "name": "Required" } }`.

| Method and path | Purpose |
| --- | --- |
| `GET /organizations`, `POST /organizations` | List (with contact and deal counts), create |
| `GET/PATCH/DELETE /organizations/{id}` | One (with contacts and deals), edit, delete |
| `GET /organizations/{id}/delete-impact` | Counts shown in the delete confirmation |
| `GET /contacts?status=`, `POST /contacts` | List, create |
| `GET/PATCH/DELETE /contacts/{id}` | One (with timeline), edit, delete |
| `GET /contacts/{id}/delete-impact` | Activity count, and deals that will lose their main contact |
| `GET /deals`, `POST /deals` | List, create |
| `GET/PATCH/DELETE /deals/{id}` | One (with timeline), edit, delete |
| `GET /deals/{id}/delete-impact` | Activity count |
| `POST /deals/{id}/move` | Body: `{ stage, before_id }`. Changes stage and place, sets probability, adds the timeline entry. Returns the updated board |
| `GET /pipeline` | Deals grouped by stage in order, with column totals |
| `POST /activities`, `PATCH/DELETE /activities/{id}` | Log, edit, delete. Stage-change entries can't be edited |
| `POST /activities/{id}/done`, `DELETE /activities/{id}/done` | Mark done, undo |
| `GET /dashboard` | All dashboard figures in one response |

List endpoints return all rows. Sorting, searching and filtering happen in the browser, which is fine for a single user with hundreds of records.

### 2.4 Screens

A fixed, narrow left rail with the Accountable mark at the top, the five sections as icons with short labels ("Orgs" for Organizations), the light/dark toggle and the Accountable name at the bottom, and a main area on the page background. Panels are white (black in dark mode) and rounded, with no outlines and no one-edge borders. Separation comes from spacing, soft shadows and, in dark mode, the step between panel and page color. The layout follows `docs/mockup/mockup-3-compact.html`.

- **Dashboard**: an "Add deal" button in the header. A row of four summary tiles: revenue won this month (with the number of deals won and last month's revenue), open pipeline value, expected revenue, and follow-ups waiting. Then the line chart of revenue won, the bar chart of deals won and a donut of expected revenue by open stage. Then the sales funnel, the open pipeline by stage (bars for value and expected revenue) and follow-ups (overdue first). Recent activity is a table across the bottom.
- **Tables**: page title, record count and Add button at the top, then the search box (and status filter on Contacts), then the table in one panel, sorted by name at first. Rows highlight on hover. Row actions (edit, delete) sit at the right as icon buttons with labels for screen readers. Clicking a name opens its page.
- **Add and edit**: a side panel from the right with the form. Required fields are marked. Save and Cancel at the bottom.
- **Delete confirmation**: a centered dialog. The delete button is Raspberry.
- **Detail pages**: a link back to the list, then a header with the name and Edit and Delete, a panel of key facts, linked records and, for contacts and deals, the timeline. The organization page has an "Add contact" button. Contact and deal pages have a "Log activity" button.
- **Pipeline**: an "Add deal" button in the header, then the totals. The board scrolls sideways if needed. Six columns, each with a coloured stage header showing deal count, value and expected revenue. The cards are white on the page background. A card being dragged lifts with a shadow and the column it will land in is highlighted.

### 2.5 Brand

- **Fonts**: Instrument Sans for headings and body. Instrument Serif only for an accent, such as the tagline in the sidebar. JetBrains Mono for numbers in tables, tiles and charts, and for identifiers. Fonts are bundled with the app (not loaded from Google at run time), because the app must work offline.
- **Surfaces**: light mode: page `#F0F4F5`, panels and cards white, text Midnight `#073B4C`. Dark mode: page `#04232E`, panels and cards black, text Sea Mist `#CDD8DB`.
- **Tokens**: every color is a named token with a light and a dark value, defined in one place. Components use tokens only, with no per-component dark overrides.
- **Colors**:
  - Primary buttons: Sea Green `#06D6A0` with Midnight text.
  - Secondary: Marigold `#FFC145`. Tertiary: Coral `#F78C6B`. Information: Cerulean `#118AB2` with white text. Alerts, late items and destructive actions: Raspberry `#EF476F` with white text.
  - Sea Green and Marigold are too bright for small text on white, so on light backgrounds text and icons in those colors use a darker shade of the same hue, and on dark backgrounds a lighter one. In dark mode, buttons and tags that would put white text on Cerulean or Raspberry below AA use an adjusted shade of that color. The dark shades are: Cerulean `#0E6F90` and Raspberry `#C42A52` for fills with white text; Cerulean `#4CC3EA`, Raspberry `#FF7A99`, Sea Green `#06D6A0`, Marigold `#FFC145` and Coral `#F78C6B` for small text and icons; secondary text `#93A9B1`. Dialogs, the side panel and a dragged card sit one step lighter than a panel (`#0B1C23`) so they stand out from it.
- **Stage colors**: New is a neutral grey-blue tint of Midnight, Qualified is Cerulean, Proposal is Marigold, Negotiation is Coral, Won is Sea Green, Lost is Raspberry. In dark mode New, Proposal, Negotiation and Won are unchanged (Midnight text passes on them), Qualified uses Cerulean `#0E6F90` and Lost uses Raspberry `#C42A52`, both with white text. The stage always appears as a text label too, so color is never the only signal.
- **Chart colors**: series use Sea Green, Marigold and Coral in that order, then Cerulean and Raspberry. A single series uses Sea Green. Chart styling follows the dataviz skill (direct labels, light gridlines, no 3D). In dark mode, axes, gridlines, labels and hover details use the dark tokens and stay readable.
- **Shapes**: rounded panels and cards. No outlines on panels. The only gradient is a faint fill under the revenue line chart. No one-edge borders and no single line across the top of a page.
- **Tone**: plain business English, short labels, no exclamation marks, no jargon. Money always carries its currency, for example `$12,400 USD`. Empty states and errors say what happened and what to do next.

### 2.6 Behavior details

- **Optimistic moves**: on drop, the board updates at once, then `POST /deals/{id}/move` confirms. On failure the card returns and a message appears.
- **Cache**: after any change, the lists, the open record, the pipeline and the dashboard are refetched, so every screen agrees.
- **Form rules**: value is a non-negative amount in dollars and cents; probability 0 to 100; email and website are checked loosely; close date is optional.
- **Deal form**: changing the stage in the form sets the probability to that stage's value and adds a timeline entry, same as dragging. A different probability typed in the same save is ignored; set it with a second edit. A new deal keeps a typed probability. Editing the probability alone does nothing else.
- **Dates**: shown as "12 Mar 2026". Follow-ups show relative wording for near dates ("Due tomorrow", "3 days overdue").
- **Follow-ups**: removing an activity's follow-up date also clears its done mark.

### 2.7 Testing

- **Backend (pytest)**: required fields, delete rules, probability on stage change, timeline entries, card ordering after moves, dashboard figures against known data, seed counts and shape.
- **Frontend (Vitest)**: formatting (money, dates), table sorting and search, form validation, board totals.
- **End to end (Playwright, installed Chrome)**: covers each main journey, including that the dark mode toggle works and is remembered after a reload: start and land on the dashboard, add/search/sort/edit/delete in each table, status filter, drag a card to another column and within a column and refresh, add a deal in a column, log an activity and follow-up and mark it done, dashboard figures after a deal is won, console free of errors.
- Tests use a separate database file, created fresh for each run.
- Unit tests cover at least 80% of the backend and of the frontend.
- `npm run check` runs formatting, lint, type and secret checks, then `npm test`.

### 2.8 Repo layout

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

## 3. Open points

- Confirm R-DATA-6: a deleted contact is cleared from its deals, and the deals stay.
- R-QA-3 is not fully met in light mode: white text on Raspberry and on Cerulean, both set by the brand, is below the contrast level for small text.
- R-RUN-4 has only been tried on Windows.
