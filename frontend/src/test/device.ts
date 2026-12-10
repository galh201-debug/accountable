import { vi } from "vitest";

/** jsdom has no device color setting. Give it one that a test can change. */
export function stubDeviceTheme(start: "light" | "dark") {
  const listeners = new Set<() => void>();
  const query = {
    matches: start === "dark",
    addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    set(theme: "light" | "dark") {
      query.matches = theme === "dark";
      listeners.forEach((listener) => listener());
    },
  };
}
