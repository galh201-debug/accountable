# Plan: dark mode

How we build what `intent.md` asks for and `docs/spec.md` (R-DARK-1 to R-DARK-5) describes. No new dependencies: the theme is a `data-theme` attribute on `<html>`, CSS variables and about 40 lines of React.

## Files that change

**Styles (the colors move into tokens)**

- `frontend/src/styles/base.css`: the `:root` block stays the one place for colors. Add the missing tokens (button text, tag fills, overlay and shadow colors, chart colors, skeleton shimmer) with their light values equal to today's. Add a `:root[data-theme="dark"]` block with the dark values.
- `frontend/src/styles/app.css`: replace the ~34 hard-coded colors (`#fff`, `#dd3a61`, `rgba(7, 59, 76, …)` and so on) with tokens. Add styles for the toggle in the rail. No dark overrides in this file.

**Theme logic (new)**

- `frontend/src/lib/theme.ts`: read and save the choice in local storage under one key, apply it to `<html>`, and fall back to light if the stored value is missing or not valid.
- `frontend/src/components/ThemeToggle.tsx`: the toggle button, with a text label for screen readers and the state announced (`aria-pressed`).
- `frontend/src/components/Shell.tsx`: put the toggle at the bottom of the rail, above the "Accountable" name.
- `frontend/index.html`: a tiny inline script that sets `data-theme` before the page paints, so a reload in dark mode doesn't flash white.
- `frontend/src/main.tsx`: only if needed to start the theme.

**Colors that live in TypeScript (must read the tokens instead)**

- `frontend/src/lib/stages.ts`: stage colors are hex values here. Move them to tokens (`--stage-new-bg` and so on) and keep only the stage-to-token-name map in code.
- `frontend/src/features/dashboard/DashboardPage.tsx`: the chart constants (`GREEN`, `MIDNIGHT`, `MUTED`, `GRID`), the tile colors, the cursor fill, the legend greys and the revenue-line dot's white fill.
- `frontend/src/features/pipeline/PipelinePage.tsx`: the two inline `rgba` bar colors in the board header.
- `frontend/src/components/Tags.tsx`: reads the stage colors, so check it after `stages.ts` changes.

**Tests**

- `frontend/src/lib/theme.test.ts` (new) and `frontend/src/components/themeToggle.test.tsx` (new).
- `frontend/src/lib/contrast.test.ts` (new): reads the token values from `base.css` and checks the contrast of each text/background pair.
- `e2e/tests/darkmode.spec.ts` (new): the toggle, the reload, and the screenshots.
- `e2e/tests/tables.spec.ts`: the late-date test expects an exact light-mode color. Leave it as it is, since light mode must not change.
- `scripts/check-spec-coverage.mjs`: R-QA-1 says "light mode, 1024 px and up". Reword to "light and dark mode".

**Docs**

- `docs/spec.md`: already updated. Re-check it at the end against what was built, in particular the adjusted dark shades.
- `docs/STATUS.md`: record the change and tick the manual checks.
- `docs/changes/dark-mode/`: the four screenshots (see Proof).

No backend, database or API files change.

## Order of work

Each phase ends with `npm run check:quick` passing, and light mode checked against the baseline.

**Phase 0. Baseline.** Before touching anything, save light-mode screenshots of every screen and record the computed colors of a set of key elements (page, panel, primary button, Late tag, each stage tag, chart bars). This is the reference for "light mode looks exactly as today".

**Phase 1. Tokens, light only.** Move every hard-coded color in CSS and TypeScript into tokens in `base.css`, with values equal to today's. Nothing visible changes. Compare against the Phase 0 baseline; any difference is a bug in this phase. This is the largest phase. It is split on purpose so that a light-mode regression can't hide behind dark-mode work.

**Phase 2. Switch and toggle.** Add `theme.ts`, the toggle, the pre-paint script and the saved choice. Add an empty `[data-theme="dark"]` block, so the toggle works end to end before any color is chosen. Add the unit tests and the e2e test for the toggle and the reload (R-DARK-1, R-DARK-2).

**Phase 3. Dark values.** Fill in the dark tokens from the brand skill: page `#04232E`, black panels and cards, Sea Mist `#CDD8DB` text. Lighter shades of Sea Green, Marigold and Coral for small text and icons. Adjusted Cerulean and Raspberry where white text on them falls below AA. Dark stage colors, tag fills, overlay and shadow colors, and a visible step between a black panel and the page, since shadows don't show on dark. Add the contrast test as the tokens are chosen (R-DARK-4).

**Phase 4. Every screen.** Go through each section in dark mode (Dashboard with its charts, the three tables, the three detail pages, Pipeline with a card being dragged, the side panel, the delete dialog, forms with errors, empty states, the loading state, the error message, toasts) and fix anything still light or unreadable by changing a token, not by adding an override (R-DARK-3). Check the pipeline drop highlight and the "late" and "done" states.

**Phase 5. Proof and docs.** Write the screenshot test, produce the four screenshots, update `STATUS.md`, re-read `spec.md` against the result, run the full `npm run check`, and walk through the app in a real browser in both modes (R-QA-5).

## Risks

1. **Light mode drifts in Phase 1.** Swapping many colors for tokens can change a shade by accident. Mitigation: the Phase 0 baseline, and a rule that Phase 1 changes no value.
2. **Chart colors don't follow the mode.** Recharts takes colors as props, and some are plain hex values in the code. If `var(--token)` works in its SVG props, use that. If any prop doesn't accept it, read the computed token value in a small hook that updates when the theme changes. Check every chart part: axes, gridlines, labels, hover box, cursor, the funnel, the donut and the dots.
3. **Black panels on `#04232E` look flat.** The brand skill sets both colors, and the spec bans outlines and one-edge borders. The step between them is small and soft shadows disappear. Mitigation: use a stronger shadow or a faint lighter surface tint token for raised things (cards being dragged, dialogs, side panel), and check by eye. If it still looks flat, raise it with Gal as a brand question before breaking a rule.
4. **Full AA in dark mode takes more than "lighter colors".** Cerulean and Raspberry buttons and tags with white text, the Won/Lost/Qualified stage tags, the translucent tag fills and the muted grey text are the likely failures. The contrast test lists every pair, so a miss shows up as a failing test and not by chance. The exact shades are decided in Phase 3 and written into `spec.md`.
5. **White flash on reload.** If the theme is applied only after React starts, a dark-mode reload flashes light first. Mitigation: the inline script in `index.html`. It must work with the app's offline rule and with the secrets and lint checks.
6. **Screenshots and tests that assume light colors.** `look.spec.ts` and the `tables.spec.ts` color assertion run in light mode only, which stays the default, so they should be unaffected. The theme is stored in local storage, so each Playwright test starts fresh and light. Confirm this in Phase 2.
7. **Coverage threshold.** Backend and frontend unit coverage must stay at 80% or more. The new files are small and fully tested, so they should raise it, but check.
8. **The spec check fails until the tests exist.** `R-DARK-1` to `R-DARK-5` are already in `spec.md`, so `npm run check:quick` fails at the spec step until Phase 2 to 5 add tests that name them. Expect that; do not weaken the check.
9. **Scope.** Not following the device's dark setting and not designing for phones are out of this change. If the toggle in the rail doesn't fit at 1024 px, fix that, but make no phone layout.

## Proof

Tests name their requirement ID, as the spec check requires.

**Unit tests (Vitest)**

| Test | Proves |
| --- | --- |
| `theme.test.ts`: with nothing stored, the theme is light | R-DARK-2 |
| `theme.test.ts`: choosing dark saves it and sets `data-theme="dark"` on `<html>`; choosing light sets it back | R-DARK-1, R-DARK-2 |
| `theme.test.ts`: a stored value that isn't `light` or `dark` is ignored and light is used | R-DARK-2 |
| `theme.test.ts`: starting up applies the stored choice | R-DARK-2 |
| `themeToggle.test.tsx`: the toggle has an accessible name, can be used with the keyboard, and its pressed state changes when clicked | R-DARK-1 |
| `themeToggle.test.tsx`: the app shell shows the toggle on every route | R-DARK-1 |
| `contrast.test.ts`: every text/background pair in the dark tokens is at least 4.5:1 (3:1 for large text and icons) | R-DARK-4 |
| `contrast.test.ts`: every dark token that light mode defines exists in both blocks, so nothing is left unset in dark | R-DARK-3 |
| `contrast.test.ts`: the light token values equal the values recorded in Phase 0 | R-DARK-5 |
| Existing `stages` and `Tags` tests still pass after the move to tokens | R-DARK-5 |

**End-to-end tests (Playwright, `e2e/tests/darkmode.spec.ts`)**

| Test | Proves |
| --- | --- |
| A new visitor sees light mode, and the toggle is visible on all five sections and on a detail page | R-DARK-1, R-DARK-2 |
| Clicking the toggle changes the page and panel colors at once, without a reload; clicking again returns to light | R-DARK-1 |
| Choose dark, reload: the page is still dark, with no light flash (the attribute is set before the first paint) and the toggle shows dark | R-DARK-2 |
| Navigating between sections and opening a side panel and a delete dialog in dark mode keeps dark colors (panel, dialog and message backgrounds are dark tokens) | R-DARK-3 |
| In dark mode the dashboard charts use dark token colors for gridlines and labels, and the pipeline stage tags are readable | R-DARK-3 |
| No request is sent to the backend when the toggle is used, and the database is not touched | R-DARK-2 |
| The console stays free of errors in dark mode on every section | R-QA-2 |
| The existing light-mode specs pass unchanged | R-DARK-5 |
| Takes the four screenshots, `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`, into `docs/changes/dark-mode/` | Success criterion 3 |

**Checks by a person**

- Walk through every screen in both modes in a real browser (R-QA-5), and look at the four screenshots.
- Tick R-QA-1 (both modes), R-QA-3 (dark contrast) and R-DASH-7 (chart details in dark) in `docs/STATUS.md`.

**Done when** `npm run check` passes with the new tests, the toggle test passes including the reload, and the four screenshots are in `docs/changes/dark-mode/`.
