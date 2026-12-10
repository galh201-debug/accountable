# Accountable: product spec

This describes the whole product as it stands today: what it is for, what it does and how it is built. A change that alters behavior updates the area files it affects, and this summary if the summary or index changes. The stack is in `docs/TECH_STACK.md`, progress and open checks are in `docs/STATUS.md`, and the look follows the brand skill in `.claude/skills/brand`, which takes priority over general design guidance.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Product

Accountable is a business management system: a sales CRM that is meant to grow into a full Business OS, including ERP. Today it is a sales CRM for one salesperson, running on their own computer, with no other systems involved. It has five sections: Dashboard, Organizations, Contacts, Deals and Pipeline, in a light mode and a dark mode. It should feel sharp, modern and professional.

It is also a course project and a learning exercise: the goal is a polished app that can be demoed and that its owner, a product manager, understands well enough to explain. It is not yet a tool to run a real business on, so data safety beyond saving changes locally is not a goal.

## Areas

The detail is in one file per area. Each requirement has an ID so tests and `docs/STATUS.md` can refer to it. Section numbers are the same across all the files.

| Area                                                      | What's in it                                                     | Requirement IDs         |
| --------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------- |
| [Organizations](specs/organizations.md)                   | The organization page                                            | R-DET-1                 |
| [Contacts](specs/contacts.md)                             | Status filter, the contact page                                  | R-TBL-3, R-DET-2        |
| [Deals](specs/deals.md)                                   | Stages, probability, late deals, deals table, deal page and form | R-REC, R-TBL-6, R-DET-3 |
| [Pipeline](specs/pipeline.md)                             | The board, dragging, board totals                                | R-PIPE                  |
| [Dashboard](specs/dashboard.md)                           | Figures, charts and follow-up lists                              | R-DASH                  |
| [Activities and follow-ups](specs/activities.md)          | Timelines, logging activities, follow-ups                        | R-DET-4 to 6            |
| [Tables, forms and detail pages](specs/shared-screens.md) | Search, sort, add, edit, delete, form rules                      | R-TBL-1, 2, 4, 5, 7     |
| [Data](specs/data.md)                                     | Data rules, record fields, sample data, database, API            | R-DATA, R-SEED          |
| [Look and quality](specs/look-and-quality.md)             | Screen layout, brand, dark mode, accessibility                   | R-QA, R-DARK            |
| [Running, architecture and testing](specs/platform.md)    | Commands, how it is built, tests, repo layout                    | R-RUN                   |

### 1.11 Not in the product today

Sign-in and users, phone layouts, following the device's own dark mode setting, AI features, email, calendar or phone integrations, other currencies, reports beyond the dashboard, tags and custom fields, editing the stages, importing and exporting, a global search across records. Nor can people other than the user of this computer reach the app.

## 3. Open points

- Confirm R-DATA-6: a deleted contact is cleared from its deals, and the deals stay.
- R-QA-3 is not fully met in light mode: white text on Raspberry and on Cerulean, both set by the brand, is below the contrast level for small text.
- R-RUN-4 has only been tried on Windows.
