# Data

Data rules, records, sample data, database and API. Part of the product spec: [summary and index](../spec.md).

## 1.2 Data

- **R-DATA-1** Every change is saved to the database straight away, so it survives a browser refresh and an app restart.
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
- **R-DATA-8** The database is Postgres on Supabase when `DATABASE_URL` is set, and a local SQLite file when it isn't. A value in the environment wins over one in `.env`.
- **R-DATA-9** Changes to the tables are migrations, applied when the app starts. A local file from before there were migrations is upgraded without losing anything.

## 1.3 Records

| Record       | Fields                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------- |
| Organization | name*, website, industry, notes                                                                   |
| Contact      | name*, email, phone, job title, organization, status*                                             |
| Deal         | name*, organization, main contact, stage*, value*, probability, close date, position in its stage |
| Activity     | type*, contact or deal*, description, happened at, follow-up date, done                           |

\* required. An organization has many contacts and many deals. An activity belongs to a contact, a deal, or both.

## 1.8 Sample data

- **R-SEED-1** About 12 organizations across at least 6 industries, 30 to 40 contacts at every status, 25 to 35 deals at every stage, and 40 to 60 activities.
- **R-SEED-2** Won and Lost deals spread over the past 12 months. Open deals expected to close over the next 3 months. At least 3 late deals.
- **R-SEED-3** Follow-ups: some due in the next days, some overdue, some done.
- **R-SEED-4** Dates are generated relative to the day of seeding, so the dashboard looks current whenever it is seeded.
- **R-SEED-5** Seeding gives the same data each time, apart from the shift in dates.

## 2.2 Database

The four record tables have an integer `id`, `created_at`, `updated_at`, `created_by` and `updated_by`. The last two hold a person's id, and are empty for sample records.

| Table           | Columns                                                                                  | Notes                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `organizations` | name, website, industry, notes                                                           |                                                                                                                           |
| `contacts`      | name, email, phone, job_title, status, organization_id                                   | `organization_id` nullable, set to null when the organization is deleted                                                  |
| `deals`         | name, organization_id, contact_id, stage, value_cents, probability, close_date, position | `organization_id` and `contact_id` nullable; `probability` is 0 to 100; `position` orders deals inside a stage            |
| `activities`    | type, contact_id, deal_id, description, occurred_at, follow_up_date, done, kind          | `kind` is `manual` or `stage_change`; at least one of `contact_id` and `deal_id` is set; deleted with its contact or deal |
| `people`        | id (from Supabase), email, full_name                                                     | One row for each person who has signed in, kept up to date from their token                                               |

- Foreign keys are switched on in SQLite so the delete rules hold.
- `value_cents` is a 64-bit number, so large deals fit in Postgres.
- The migrations are in `backend/migrations/`. In Postgres they also lock every table against outside access (R-AUTH-5); a new table needs the same.
- Stage-change entries are rows in `activities` with `kind = stage_change`, linked to the deal and its main contact. Their description reads "Moved from Proposal to Negotiation". They have no follow-up and can't be edited. They are deleted only along with the deal.
- Card order: `position` is a number per stage. Moving a card sets it to between its new neighbours, and the column is renumbered when gaps get too small. This lets a card stay wherever it was dropped.
- Dates are stored as ISO dates and timestamps. "Today" for lateness and follow-ups is the user's local date.

## 2.3 API

JSON under `/api`. Errors use one shape, `{ "detail": "message", "fields": { "name": "Required" } }`. Every route needs `Authorization: Bearer <token>` apart from the first two (R-AUTH-1). Record and activity replies carry `created_by_name` and `updated_by_name`.

| Method and path                                              | Purpose                                                                                                                                                                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`, `GET /config`                                 | Is it up; the Supabase address and publishable key the browser signs in with                                                                                                                 |
| `GET /me`                                                    | The signed-in person's name and email                                                                                                                                                        |
| `GET /organizations`, `POST /organizations`                  | List (with contact and deal counts), create                                                                                                                                                  |
| `GET/PATCH/DELETE /organizations/{id}`                       | One (with contacts and deals), edit, delete                                                                                                                                                  |
| `GET /organizations/{id}/delete-impact`                      | Counts shown in the delete confirmation                                                                                                                                                      |
| `GET /contacts?status=`, `POST /contacts`                    | List, create                                                                                                                                                                                 |
| `GET/PATCH/DELETE /contacts/{id}`                            | One (with timeline), edit, delete                                                                                                                                                            |
| `GET /contacts/{id}/delete-impact`                           | Activity count, and deals that will lose their main contact                                                                                                                                  |
| `GET /deals`, `POST /deals`                                  | List, create                                                                                                                                                                                 |
| `GET/PATCH/DELETE /deals/{id}`                               | One (with timeline), edit, delete                                                                                                                                                            |
| `GET /deals/{id}/delete-impact`                              | Activity count                                                                                                                                                                               |
| `POST /deals/{id}/move`                                      | Body: `{ stage, before_id }`. Changes stage and place, sets probability, adds the timeline entry. Returns the updated board                                                                  |
| `GET /pipeline`                                              | Deals grouped by stage in order, with column totals                                                                                                                                          |
| `POST /activities`, `PATCH/DELETE /activities/{id}`          | Log, edit, delete. Stage-change entries can't be edited                                                                                                                                      |
| `POST /activities/{id}/done`, `DELETE /activities/{id}/done` | Mark done, undo                                                                                                                                                                              |
| `GET /search?q=`                                             | `{ organizations, contacts, deals }`, each `{ id, name }`, at most 8, by name                                                                                                                |
| `GET /dashboard`                                             | All dashboard figures in one response                                                                                                                                                        |
| `GET /copilot`                                               | `{ ready, model }`: whether an OpenRouter key is set (R-COP-19), and the model's name for the privacy note (R-COP-21)                                                                         |
| `POST /copilot`                                              | Body: the conversation so far. Streams the reply as it happens: tool steps, a change card to confirm, the answer, or an error (R-COP-9 to 27)                                                |
| `POST /copilot/confirm`                                      | Body: the conversation and the card the person confirmed. Checks the card again against the records, runs the change only if it still matches, then streams the rest of the reply (R-COP-12) |

List endpoints return all rows. Sorting, table search and filtering happen in the browser, which is fine for a small team with hundreds of records.
