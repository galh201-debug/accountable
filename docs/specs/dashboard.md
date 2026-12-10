# Dashboard

The figures and charts on the first screen. Part of the product spec: [summary and index](../spec.md).

## 1.7 Dashboard

- **R-DASH-1** Deals won and revenue won by month, for the last 12 months (line chart for revenue won; bar chart for deals won).
- **R-DASH-2** Open pipeline: total value and expected revenue, and a visual of the pipeline by stage.
- **R-DASH-3** Sales funnel: the value of deals that reach each stage (a deal in Negotiation counts toward New, Qualified, Proposal and Negotiation; a Won deal counts toward all of those and Won). Lost deals are left out, since how far they got is not recorded.
- **R-DASH-4** Recent activity: the latest 10 activities and stage changes, newest first, each linking to its record and showing who added it.
- **R-DASH-5** Follow-ups: activities with a follow-up date that are not done, split into overdue and upcoming, each with a "Mark done" action and showing who added it.
- **R-DASH-6** Every figure matches the data and updates after a deal is won or a follow-up is added or completed.
- **R-DASH-7** Has at least a line chart, a bar chart and a pipeline visual. Charts have hover details, labelled axes and readable values.

## 2.4 Screens

- **Dashboard**: an "Add deal" button in the header. A row of four summary tiles: revenue won this month (with the number of deals won and last month's revenue), open pipeline value, expected revenue, and follow-ups waiting. Then the line chart of revenue won, the bar chart of deals won and a donut of expected revenue by open stage. Then the sales funnel, the open pipeline by stage (bars for value and expected revenue) and follow-ups (overdue first). Recent activity is a table across the bottom.
