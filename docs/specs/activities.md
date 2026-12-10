# Activities and follow-ups

Timelines, logged activities and follow-ups. Part of the product spec: [summary and index](../spec.md).

## 1.5 Detail pages

- **R-DET-4** A timeline is newest first. It holds activities and automatic stage-change entries, each showing who added it (R-WHO-6).
- **R-DET-5** From a contact or deal page the user can log an activity (type, description, when it happened, optional follow-up date) and edit or delete any logged activity. Stage-change entries can't be edited, completed or deleted on their own.
- An activity logged on a deal is also linked to the deal's main contact, so it shows on both timelines.
- **R-DET-6** An activity with a follow-up date shows it, with a "Mark done" action. Marking done can be undone.

## 2.6 Behavior details

- **Follow-ups**: removing an activity's follow-up date also clears its done mark.
