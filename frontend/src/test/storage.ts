import { vi } from "vitest";

/** An in-memory local storage. Node's own `localStorage` hides jsdom's, and it has no working storage file here. */
export function stubLocalStorage() {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  });
}
