export type Theme = "light" | "dark" | "system";

/** The same key is read by the inline script in index.html, which runs before the page paints. */
export const THEME_KEY = "accountable-theme";

const DEVICE_IS_DARK = "(prefers-color-scheme: dark)";

/** What is chosen now, kept here too because storage can be blocked. */
let chosen: Theme = "light";

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isTheme(stored) ? stored : "light";
  } catch {
    return "light"; // storage can be blocked, and light is the default anyway
  }
}

const deviceSetting = () => window.matchMedia?.(DEVICE_IS_DARK);

function apply() {
  const dark = chosen === "system" ? deviceSetting()?.matches : chosen === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function chooseTheme(theme: Theme) {
  chosen = theme;
  apply();
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // the choice still applies until the page is closed
  }
}

export function startTheme() {
  chosen = readTheme();
  apply();
  // Under "system", follow the device when its setting changes while the app is open.
  deviceSetting()?.addEventListener("change", apply);
}
