# Look and quality

Layout, brand, dark mode and the quality bar. Part of the product spec: [summary and index](../spec.md).

## 1.9 Quality

- **R-QA-1** Light and dark mode (see 1.10 below for dark mode), designed for laptop and desktop screens (1280 px wide and up; usable at 1024 px).
- **R-QA-2** No errors in the browser console during normal use.
- **R-QA-3** Text contrast meets WCAG AA in dark mode, and in light mode apart from the gap listed in section 3 of `docs/spec.md`. Every control works from the keyboard and has a visible focus state.
- **R-QA-4** Pages show a loading state and a clear error message if the backend can't be reached.
- **R-QA-5** Before a version is called done, it is used end to end in a real browser, every section and action, each screen checked by eye, in both modes.

## 1.10 Dark mode

- **R-DARK-1** The menu under your initials offers three themes: Light, Dark and System. The page changes at once, without a reload.
- **R-DARK-2** Light is the default. The choice is saved in the browser (local storage) and used on the next visit and after a reload, from the first paint. System follows the device's setting, also when it changes while the app is open. Nothing is sent to the backend or stored in the database.
- **R-DARK-3** Every section and screen follows the mode: tables, detail pages, pipeline, dashboard, charts, side panels, dialogs, forms, error and empty messages.
- **R-DARK-4** Text, icons and controls in dark mode meet WCAG AA. Where a brand color fails on its background, dark mode uses an adjusted shade of the same hue.
- **R-DARK-5** Light mode's colors are as they were before dark mode.

## 1.15 User menu

- **R-MENU-1** Every page has a button with your initials at the bottom of the left rail, above the Accountable name. The initials come from your full name, or your email without one.
- **R-MENU-2** It opens a menu with your name and email, the three themes and "Sign out". It works from the keyboard: arrows move, Enter chooses, Escape and Tab close.
- **R-MENU-3** "Sign out" returns you to the sign-in screen on this device. Other devices stay signed in.

## 2.4 Screens

A fixed, narrow left rail with the Accountable mark at the top, the five sections as icons with short labels ("Orgs" for Organizations), your initials and the Accountable name at the bottom, and a main area on the page background with the search box and the Copilot button at its top right. The Copilot panel opens on the right (see `docs/specs/copilot.md`). Panels are white (black in dark mode) and rounded, with no outlines and no one-edge borders. Separation comes from spacing, soft shadows and, in dark mode, the step between panel and page color. The layout follows `docs/mockup/mockup-3-compact.html`.

## 2.5 Brand

- **Fonts**: Instrument Sans for headings and body. Instrument Serif only for an accent, such as the tagline in the sidebar. JetBrains Mono for numbers in tables, tiles and charts, and for identifiers. Fonts are bundled with the app (not loaded from Google at run time), because the app must work offline.
- **Surfaces**: light mode: page `#F0F4F5`, panels and cards white, text Midnight `#073B4C`. Dark mode: page `#04232E`, panels and cards black, text Sea Mist `#CDD8DB`.
- **Tokens**: every color is a named token with a light and a dark value, defined in one place. Components use tokens only, with no per-component dark overrides.
- **Colors**:
  - Primary buttons: Sea Green `#06D6A0` with Midnight text.
  - Secondary: Marigold `#FFC145`. Tertiary: Coral `#F78C6B`. Information: Cerulean `#118AB2` with white text. Alerts, late items and destructive actions: Raspberry `#EF476F` with white text.
  - Sea Green and Marigold are too bright for small text on white, so on light backgrounds text and icons in those colors use a darker shade of the same hue, and on dark backgrounds a lighter one. In dark mode, buttons and tags that would put white text on Cerulean or Raspberry below AA use an adjusted shade of that color. The dark shades are: Cerulean `#0E6F90` and Raspberry `#C42A52` for fills with white text; Cerulean `#4CC3EA`, Raspberry `#FF7A99`, Sea Green `#06D6A0`, Marigold `#FFC145` and Coral `#F78C6B` for small text and icons; secondary text `#93A9B1`. Dialogs, the side panel and a dragged card sit one step lighter than a panel (`#0B1C23`) so they stand out from it.
- **Stage colors**: New is a neutral grey-blue tint of Midnight, Qualified is Cerulean, Proposal is Marigold, Negotiation is Coral, Won is Sea Green, Lost is Raspberry. In dark mode New, Proposal, Negotiation and Won are unchanged (Midnight text passes on them), Qualified uses Cerulean `#0E6F90` and Lost uses Raspberry `#C42A52`, both with white text. The stage always appears as a text label too, so color is never the only signal.
- **Chart colors**: series use Sea Green, Marigold and Coral in that order, then Cerulean and Raspberry. A single series uses Sea Green. Chart styling follows the dataviz skill (direct labels, light gridlines, no 3D). In dark mode, axes, gridlines, labels and hover details use the dark tokens and stay readable.
- **Shapes**: rounded panels and cards. No outlines on panels. The only gradient is a faint fill under the revenue line chart. No one-edge borders and no single line across the top of a page.
- **Tone**: plain business English, short labels, no exclamation marks, no jargon. Money always carries its currency, for example `$12,400 USD`. Empty states and errors say what happened and what to do next.

## 2.6 Behavior details

- **Dates**: shown as "12 Mar 2026". Follow-ups show relative wording for near dates ("Due tomorrow", "3 days overdue").
