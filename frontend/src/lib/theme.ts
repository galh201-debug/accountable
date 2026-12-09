export type Theme = "light" | "dark";

/** The same key is read by the inline script in index.html, which runs before the page paints. */
export const THEME_KEY = "accountable-theme";

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isTheme(stored) ? stored : "light";
  } catch {
    return "light"; // storage can be blocked, and light is the default anyway
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function chooseTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // the choice still applies until the page is closed
  }
}

export function startTheme() {
  applyTheme(readTheme());
}
