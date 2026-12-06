# Status

The app itself has not been built yet. Requirements and design are in `docs/specs.md`.

## Done

- **Chosen design: mockup 3, "Compact"** (`docs/mockup/mockup-3-compact.html`). A static HTML design of the dashboard and the pipeline: a narrow icon rail, a Midnight summary band, a denser grid with a donut and an activity table, and a board with coloured stage headers and a probability bar on each card. It follows `docs/specs.md` and the brand skill, uses bundled fonts and needs no internet.
  - Open the HTML file in a browser. The nav switches between the dashboard and the pipeline.
  - Screenshots at 1600 px wide, taken with Playwright in Chrome: `mockup-3-compact-dashboard.png` and `mockup-3-compact-pipeline.png`.
  - The sample figures are made up and live in `docs/mockup/shared/mock.js`.
  - Two other layouts (sidebar, top bar) were drawn and not chosen. They are on the branch `worktree-mockups`.
