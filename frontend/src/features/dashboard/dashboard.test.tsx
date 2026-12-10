import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "../../api/types";
import { stubChartSize } from "../../test/layout";
import { activity, daysFromToday, emptyDashboard, refusal } from "../../test/records";
import { mockFetch, renderApp } from "../../test/utils";
import { DashboardPage } from "./DashboardPage";

beforeEach(() => stubChartSize());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const overdue = activity(1, {
  type: "call",
  description: "Chase the signature",
  deal_id: 7,
  deal_name: "Fleet renewal",
  follow_up_date: daysFromToday(-3),
});
const upcoming = activity(2, {
  type: "email",
  description: null,
  contact_id: 4,
  contact_name: "Ada Lovelace",
  follow_up_date: daysFromToday(1),
});

function sampleDashboard(): Dashboard {
  return {
    tiles: {
      revenue_won_month_cents: 1_240_000,
      deals_won_month: 1,
      open_pipeline_cents: 9_000_000,
      expected_revenue_cents: 3_000_000,
      open_deal_count: 5,
    },
    won_by_month: [
      { month: "2026-01", deals_won: 2, revenue_cents: 500_000 },
      { month: "2026-02", deals_won: 3, revenue_cents: 800_000 },
      { month: "2026-03", deals_won: 1, revenue_cents: 1_240_000 },
    ],
    pipeline: [
      { stage: "New", count: 2, value_cents: 4_000_000, expected_revenue_cents: 200_000 },
      { stage: "Proposal", count: 3, value_cents: 5_000_000, expected_revenue_cents: 2_000_000 },
    ],
    funnel: [
      { stage: "New", count: 6, value_cents: 10_000_000 },
      { stage: "Won", count: 1, value_cents: 1_240_000 },
    ],
    follow_ups: { overdue: [overdue], upcoming: [upcoming] },
    recent_activity: [
      activity(10, {
        kind: "stage_change",
        description: "Moved from Proposal to Negotiation",
        deal_id: 7,
        deal_name: "Fleet renewal",
        contact_id: 4,
        contact_name: "Ada Lovelace",
        occurred_at: "2026-03-14T09:00:00",
      }),
      activity(11, {
        type: "email",
        description: null,
        contact_id: 5,
        contact_name: "Grace Hopper",
        occurred_at: "2026-03-02T09:00:00",
      }),
    ],
  };
}

async function showDashboard(data = sampleDashboard()) {
  mockFetch({ "GET /dashboard": () => data });
  renderApp(<DashboardPage />);
  await screen.findByRole("heading", { name: "Dashboard" });
}

/** Charts show their hover details to keyboard users too: focus the chart and step along it. */
async function stepAlongChart(name: RegExp) {
  const chart = screen.getByRole("img", { name });
  const surface = await within(chart).findByRole("application");
  act(() => surface.focus());
  await userEvent.setup().keyboard("{ArrowRight}");
  return chart;
}

describe("R-WHO-6 dashboard lists", () => {
  it("name who added each follow-up and each recent activity", async () => {
    const data = sampleDashboard();
    data.follow_ups.overdue[0] = { ...overdue, created_by_name: "Ada Admin" };
    data.recent_activity[0] = { ...data.recent_activity[0], created_by_name: "Ben Builder" };
    await showDashboard(data);
    expect(screen.getByText("· Added by Ada Admin")).toBeInTheDocument();
    expect(screen.getByText("Added by Ben Builder")).toBeInTheDocument();
  });
});

describe("R-DASH-2 summary figures", () => {
  it("shows the four tiles with the month's wins and last month's revenue", async () => {
    await showDashboard();
    expect(screen.getByTestId("tile-revenue-won")).toHaveTextContent("$12,400USD");
    expect(screen.getByText(/won, \$8,000 USD in February/)).toHaveTextContent("1 deal won");
    expect(screen.getByTestId("tile-pipeline")).toHaveTextContent("$90,000USD");
    expect(screen.getByText("5 open deals")).toBeInTheDocument();
    expect(screen.getByTestId("tile-expected")).toHaveTextContent("$30,000USD");
    expect(screen.getByTestId("tile-followups")).toHaveTextContent("2");
    expect(screen.getByText("1 overdue, 1 coming up")).toBeInTheDocument();
  });

  it("draws the open pipeline by stage with value and expected revenue", async () => {
    await showDashboard();
    expect(screen.getByTitle("Proposal: $50,000 USD in 3 deals, expected $20,000 USD")).toBeInTheDocument();
    expect(screen.getByTitle("New: $40,000 USD in 2 deals, expected $2,000 USD")).toBeInTheDocument();
    expect(screen.getByText("$22k")).toBeInTheDocument();
  });

  it("R-DASH-3 shows the value reaching each funnel stage", async () => {
    await showDashboard();
    expect(screen.getByTitle("New: $100,000 USD across 6 deals")).toHaveTextContent("$100,000 USD");
    expect(screen.getByTitle(/^Won: \$12,400 USD across/)).toHaveTextContent("$12,400 USD");
  });
});

describe("R-DASH-1 monthly charts", () => {
  it("labels both charts' axes and months", async () => {
    await showDashboard();
    const revenue = screen.getByRole("img", { name: /line chart of revenue won/i });
    const deals = screen.getByRole("img", { name: /bar chart of deals won/i });
    expect(await within(revenue).findByText("Revenue won (USD)")).toBeInTheDocument();
    expect(within(revenue).getByText("Feb")).toBeInTheDocument();
    expect(await within(deals).findByText("Deals won")).toBeInTheDocument();
    expect(within(deals).getByText("Mar")).toBeInTheDocument();
  });

  it("R-DASH-7 shows a month's revenue as hover details", async () => {
    await showDashboard();
    const chart = await stepAlongChart(/line chart of revenue won/i);
    expect(await within(chart).findByText("$8,000 USD")).toBeInTheDocument();
  });

  it("R-DASH-7 shows a month's deal count as hover details", async () => {
    await showDashboard();
    const chart = await stepAlongChart(/bar chart of deals won/i);
    expect(await within(chart).findByText("3 deals won")).toBeInTheDocument();
  });
});

describe("R-DASH-5 follow-ups", () => {
  it("lists overdue first, each linking to its record", async () => {
    await showDashboard();
    const [first, second] = screen.getAllByTestId("follow-up");
    expect(first).toHaveTextContent("3 days overdue");
    expect(within(first).getByRole("link", { name: "Chase the signature" })).toHaveAttribute("href", "/deals/7");
    expect(second).toHaveTextContent("Due tomorrow");
    expect(within(second).getByRole("link", { name: "Follow up on email" })).toHaveAttribute("href", "/contacts/4");
  });

  it("R-DASH-6 marking one done saves it and updates the figures", async () => {
    let data = sampleDashboard();
    const { calls } = mockFetch({
      "GET /dashboard": () => data,
      "POST /activities/1/done": () => {
        data = { ...data, follow_ups: { overdue: [], upcoming: [upcoming] } };
        return { ...overdue, done: true };
      },
    });
    renderApp(<DashboardPage />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /Mark done.*Chase the signature/ }));
    await waitFor(() => expect(screen.getByTestId("tile-followups")).toHaveTextContent("1"));
    expect(screen.queryByText("Chase the signature")).not.toBeInTheDocument();
    expect(screen.getByText("0 overdue")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST" && c.path === "/activities/1/done")).toBe(true);
  });
});

describe("R-DASH-4 recent activity", () => {
  it("lists activities and stage changes with links to their records", async () => {
    await showDashboard();
    const [, stageChange, email] = screen.getAllByRole("row");
    expect(stageChange).toHaveTextContent("Stage change");
    expect(stageChange).toHaveTextContent("Moved from Proposal to Negotiation");
    expect(stageChange).toHaveTextContent("Ada Lovelace");
    expect(stageChange).toHaveTextContent("14 Mar 2026");
    expect(within(stageChange).getByRole("link", { name: "Fleet renewal" })).toHaveAttribute("href", "/deals/7");
    expect(email).toHaveTextContent("Email");
    expect(email).toHaveTextContent("No description");
    expect(within(email).getByRole("link", { name: "Grace Hopper" })).toHaveAttribute("href", "/contacts/5");
  });

  it("says what to do when there is nothing yet", async () => {
    await showDashboard(emptyDashboard());
    expect(screen.getByText(/Nothing waiting/)).toBeInTheDocument();
    expect(screen.getByText(/No activity yet/)).toBeInTheDocument();
    expect(screen.getByTestId("tile-revenue-won")).toHaveTextContent("$0USD");
    expect(screen.getByText(/in last month/)).toHaveTextContent("0 deals won, $0 USD in last month");
  });
});

describe("dashboard page", () => {
  it("opens the new deal form from the header", async () => {
    mockFetch({
      "GET /dashboard": () => emptyDashboard(),
      "GET /contacts": () => [],
      "GET /organizations": () => [],
    });
    renderApp(<DashboardPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add deal" }));
    expect(screen.getByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("R-QA-4 shows loading, then a clear error that can be retried", async () => {
    let serverUp = false;
    mockFetch({
      "GET /dashboard": () => (serverUp ? emptyDashboard() : refusal(500, "The database is locked.")),
    });
    renderApp(<DashboardPage />);
    expect(screen.getByRole("status", { name: "Loading the dashboard" })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("The database is locked.");
    serverUp = true;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});
