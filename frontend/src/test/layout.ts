import { vi } from "vitest";

/**
 * jsdom does no layout, so charts would have no size and draw nothing. Give every element one.
 * Undo with vi.restoreAllMocks() and vi.unstubAllGlobals().
 */
export function stubChartSize(width = 600, height = 250) {
  class IdleResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", IdleResizeObserver);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(height);
}
