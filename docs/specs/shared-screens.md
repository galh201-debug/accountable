# Tables, forms and detail pages

What Organizations, Contacts and Deals screens have in common. Part of the product spec: [summary and index](../spec.md).

## 1.4 Tables

- **R-TBL-1** Each table has a search box, columns sortable by clicking the heading (click again to reverse), an "Add" button, and edit and delete on every row.
- **R-TBL-2** Search matches any visible text column and updates as the user types.
- **R-TBL-4** Adding and editing happen in a form in a side panel. The form validates before saving.
- **R-TBL-5** Delete opens a confirmation. It says what will happen to linked records with the counts, for example "3 contacts and 2 deals will be kept and unlinked" or "4 activities will be deleted".
- **R-TBL-7** Empty tables and searches with no matches show a short message and, for empty tables, the Add button.

## 2.4 Screens

- **Tables**: page title, record count and Add button at the top, then the search box (and status filter on Contacts), then the table in one panel, sorted by name at first. Rows highlight on hover. Row actions (edit, delete) sit at the right as icon buttons with labels for screen readers. Clicking a name opens its page.
- **Add and edit**: a side panel from the right with the form. Required fields are marked. Save and Cancel at the bottom.
- **Delete confirmation**: a centered dialog. The delete button is Raspberry.
- **Detail pages**: a link back to the list, then a header with the name and Edit and Delete, a panel of key facts, linked records and, for contacts and deals, the timeline. The organization page has an "Add contact" button. Contact and deal pages have a "Log activity" button.

## 2.6 Behavior details

- **Cache**: after any change, the lists, the open record, the pipeline and the dashboard are refetched, so every screen agrees.
- **Form rules**: value is a non-negative amount in dollars and cents; probability 0 to 100; email and website are checked loosely; close date is optional.
