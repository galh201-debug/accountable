# Accountable: product spec

This describes the whole product as it stands today: what it is for, what it does and how it is built. A change that alters behavior updates the area files it affects, and this summary if the summary or index changes. The stack is in `docs/TECH_STACK.md`, progress and open checks are in `docs/STATUS.md`, and the look follows the brand skill in `.claude/skills/brand`, which takes priority over general design guidance.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Product

Accountable is a business management system: a sales CRM that is meant to grow into a full Business OS, including ERP. Today it is a sales CRM that a small team shares on the web: everyone signs in and works on the same records, and each record shows who added it. Supabase provides sign-in and the database, and Render runs the app. It has five sections: Dashboard, Organizations, Contacts, Deals and Pipeline, in a light mode and a dark mode, or following the device's setting. A Copilot panel, opened from the top bar, answers questions about the records in plain English and makes everyday changes once the user confirms them; it never deletes. It should feel sharp, modern and professional.

It is also a course project and a learning exercise: the goal is a polished app that can be demoed and that its owner, a product manager, understands well enough to explain. It is not yet a tool to run a real business on, so data safety beyond sign-in and saving changes is not a goal.

## Areas

The detail is in one file per area. Each requirement has an ID so tests and `docs/STATUS.md` can refer to it. Section numbers are the same across all the files.

| Area                                                      | What's in it                                                            | Requirement IDs         |
| --------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------- |
| [Organizations](specs/organizations.md)                   | The organization page                                                   | R-DET-1                 |
| [Contacts](specs/contacts.md)                             | Status filter, the contact page                                         | R-TBL-3, R-DET-2        |
| [Deals](specs/deals.md)                                   | Stages, probability, late deals, deals table, deal page and form        | R-REC, R-TBL-6, R-DET-3 |
| [Pipeline](specs/pipeline.md)                             | The board, dragging, board totals                                       | R-PIPE                  |
| [Sign-in and who did what](specs/sign-in.md)              | Signing in, who added and last changed each record                      | R-AUTH, R-WHO           |
| [Search](specs/search.md)                                 | Finding any record from the top bar                                     | R-SRCH                  |
| [Dashboard](specs/dashboard.md)                           | Figures, charts and follow-up lists                                     | R-DASH                  |
| [Activities and follow-ups](specs/activities.md)          | Timelines, logging activities, follow-ups                               | R-DET-4 to 6            |
| [Tables, forms and detail pages](specs/shared-screens.md) | Search, sort, add, edit, delete, form rules                             | R-TBL-1, 2, 4, 5, 7     |
| [Data](specs/data.md)                                     | Data rules, record fields, sample data, database, API                   | R-DATA, R-SEED          |
| [Look and quality](specs/look-and-quality.md)             | Screen layout, brand, dark mode, user menu, accessibility               | R-QA, R-DARK, R-MENU    |
| [Copilot](specs/copilot.md)                               | The chat panel: questions, changes with confirmation, safety, the model | R-COP                   |
| [Running, architecture and testing](specs/platform.md)    | Commands, how it is built, tests, repo layout                           | R-RUN                   |

### 1.11 Not in the product today

Sign-up, roles and permissions, signing in with Google or magic links, password reset, phone layouts, AI features beyond the Copilot, email, calendar or phone integrations, other currencies, reports beyond the dashboard, tags and custom fields, editing the stages, importing and exporting. Records in the local SQLite file are not moved to Supabase.

## 3. Open points

- Confirm R-DATA-6: a deleted contact is cleared from its deals, and the deals stay.
- R-QA-3 is not fully met in light mode: white text on Raspberry and on Cerulean, both set by the brand, is below the contrast level for small text.
- R-RUN-4 has only been tried on Windows.
- Signing in against the real Supabase project has not been tried, and the app is not yet deployed to Render.
- A signed-in person can change their own full name by calling Supabase directly, and so how they appear on records.
- The Copilot's answers depend on a free model that changes over time, so their quality varies. Only the confirmation step (R-COP-10) is guaranteed.
