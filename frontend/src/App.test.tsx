import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { stubChartSize } from "./test/layout";
import { emptyDashboard } from "./test/records";
import { signInRoutes, startSignedIn } from "./test/supabase";
import { boardOf, mockFetch } from "./test/utils";

vi.mock("@supabase/supabase-js", () => import("./test/supabase"));

beforeEach(() => {
  stubChartSize();
  startSignedIn();
  mockFetch({
    ...signInRoutes,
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
  const menu = () => within(screen.getByRole("navigation", { name: "Main" }));

  async function openAndClick(link: string, title: string) {
    await userEvent.setup().click(menu().getByRole("link", { name: link }));
    expect(await pageTitle(title)).toBeInTheDocument();
    expect(menu().getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");
  }

  it("opens on the dashboard", async () => {
    render(<App />);
    expect(await pageTitle("Dashboard")).toBeInTheDocument();
    expect(menu().getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  });

  it.each([
    ["Orgs", "Organizations"],
    ["Contacts", "Contacts"],
    ["Deals", "Deals"],
    ["Pipeline", "Pipeline"],
  ])("moves to %s and back to the dashboard", async (link, title) => {
    render(<App />);
    await pageTitle("Dashboard");
    await openAndClick(link, title);
    await openAndClick("Dashboard", "Dashboard");
  });

  it("explains how to get back from an unknown address", async () => {
    window.history.pushState({}, "", "/nowhere");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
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
