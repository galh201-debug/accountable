# Pipeline

The board of deals by stage. Part of the product spec: [summary and index](../spec.md).

## 1.6 Pipeline

- **R-PIPE-1** One column per stage, in order: New, Qualified, Proposal, Negotiation, Won, Lost. Each card shows deal name, organization, value, probability and close date, and a Late tag when it applies.
- **R-PIPE-2** Dragging a card to another column changes the deal's stage (and probability, per R-REC-2). Dragging within a column changes its place. A card can be dropped anywhere in a column and stays where it was dropped, including after a refresh.
- **R-PIPE-3** Every stage change creates a timeline entry such as "Moved from Proposal to Negotiation". This includes Won and Lost, and changes made from the deal form.
- **R-PIPE-4** The board header shows total value, expected revenue and count of open deals, and the open value split by stage. Each column header shows its deal count, value and expected revenue. These update the moment a card moves, before the server replies. If the server rejects the move, the card goes back and an error is shown.
- **R-PIPE-5** Each column has an "Add deal" button. The new deal starts at that column's stage.
- **R-PIPE-6** Clicking a card, or pressing Enter on it, opens the deal's page. Dragging must not trigger the click.
- **R-PIPE-7** Dragging works with the mouse and from the keyboard (Space picks up and drops, arrow keys move, Escape cancels).

## 2.4 Screens

- **Pipeline**: an "Add deal" button in the header, then the totals. The board scrolls sideways if needed. Six columns, each with a coloured stage header showing deal count, value and expected revenue. The cards are white on the page background. A card being dragged lifts with a shadow and the column it will land in is highlighted.

## 2.6 Behavior details

- **Optimistic moves**: on drop, the board updates at once, then `POST /deals/{id}/move` confirms. On failure the card returns and a message appears.
