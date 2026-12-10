# Deals

Deals, their stages, probability and dates. Part of the product spec: [summary and index](../spec.md).

## 1.3 Records

- **R-REC-1** Stage probabilities: New 5%, Qualified 20%, Proposal 40%, Negotiation 70%, Won 100%, Lost 0%.
- **R-REC-2** A new deal starts with its stage's probability. When a deal changes stage, by drag or by edit, it takes the new stage's probability. A probability set by hand stays until the stage next changes.
- A deal moved to Won with no close date, or a future one, gets today's date. A Won deal never has a future close date, also when only the date is edited.
- **R-REC-3** Expected revenue of a deal is value × probability. Open deals are those not in Won or Lost.
- **R-REC-4** A deal is late when it is open and its close date is before today.

## 1.4 Tables

- **R-TBL-6** Deals table columns: name, organization, main contact, stage, value, probability, expected close date. Late deals are marked with a Raspberry date and a "Late" tag.

## 1.5 Detail pages

- **R-DET-3** Deal page: details, who added it and who last changed it (R-WHO-6), its organization and main contact, and its timeline.

## 2.6 Behavior details

- **Deal form**: changing the stage in the form sets the probability to that stage's value and adds a timeline entry, same as dragging. A different probability typed in the same save is ignored; set it with a second edit. A new deal keeps a typed probability. Editing the probability alone does nothing else.
