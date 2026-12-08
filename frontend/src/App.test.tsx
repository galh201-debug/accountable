import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { stubChartSize } from "./test/layout";
import { emptyDashboard } from "./test/records";
import { boardOf, mockFetch } from "./test/utils";

beforeEach(() => {
  stubChartSize();
  mockFetch({
    "GET /dashboard": () => emptyDashboard(),
    "GET /organizations": () => [],
    "GET /contacts": () => [],
    "GET /deals": () => [],
    "GET /pipeline": () => boardOf([]),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

const pageTitle = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("R-RUN-1 the app", () => {
  it("opens on the dashboard and moves between the five sections", async () => {
    render(<App />);
    expect(await pageTitle("Dashboard")).toBeInTheDocument();
    const menu = within(screen.getByRole("navigation", { name: "Main" }));
    const user = userEvent.setup();
    const sections = [
      ["Orgs", "Organizations"],
      ["Contacts", "Contacts"],
      ["Deals", "Deals"],
      ["Pipeline", "Pipeline"],
      ["Dashboard", "Dashboard"],
    ];
    for (const [link, title] of sections) {
      await user.click(menu.getByRole("link", { name: link }));
      expect(await pageTitle(title)).toBeInTheDocument();
      expect(menu.getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");
    }
  });

  it("explains how to get back from an unknown address", () => {
    window.history.pushState({}, "", "/nowhere");
    render(<App />);
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  it("starts in the page's root element", async () => {
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
    await act(() => import("./main"));
    expect(await within(root).findByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
    root.remove();
  });
});
