import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boardOf, deal, mockFetch, renderApp } from "../../test/utils";
import { PipelinePage } from "./PipelinePage";

afterEach(() => vi.unstubAllGlobals());

function board() {
  return boardOf([
    deal(1, "Fleet tracking", "Proposal", 10000, {
      organization_name: "Northwind",
      late: true,
      close_date: "2026-01-10",
    }),
    deal(2, "Solar install", "Proposal", 20000, { organization_name: "Brightwave" }),
    deal(3, "Old win", "Won", 5000, { close_date: "2025-12-01" }),
  ]);
}

async function open() {
  mockFetch({ "GET /pipeline": () => board(), "GET /organizations": () => [], "GET /contacts": () => [] });
  renderApp(<PipelinePage />, "/pipeline");
  await screen.findByText("Fleet tracking");
}

describe("R-PIPE-1 columns and cards", () => {
  it("has one column per stage, in order", async () => {
    await open();
    const columns = screen.getAllByRole("region").map((r) => r.getAttribute("data-stage"));
    expect(columns).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  });

  it("cards show name, organization, value and close date", async () => {
    await open();
    const card = screen.getByTestId("card-2");
    expect(within(card).getByText("Solar install")).toBeInTheDocument();
    expect(within(card).getByText("Brightwave")).toBeInTheDocument();
    expect(within(card).getByText("$20,000 USD")).toBeInTheDocument();
    expect(within(card).getByText("1 Apr 2026")).toBeInTheDocument();
  });

  it("R-TBL-6 shows the Late tag on late open deals only", async () => {
    await open();
    expect(within(screen.getByTestId("card-1")).getByText("Late")).toBeInTheDocument();
    expect(within(screen.getByTestId("card-2")).queryByText("Late")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("card-3")).queryByText("Late")).not.toBeInTheDocument();
  });
});

describe("R-PIPE-4 totals", () => {
  it("the board header counts open deals only, and each column shows its own", async () => {
    await open();
    expect(screen.getByTestId("board-count")).toHaveTextContent("2");
    expect(screen.getByTestId("board-value")).toHaveTextContent("$30,000 USD");
    // 10,000 and 20,000 in Proposal at 40%
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$12,000 USD");
    expect(screen.getByTestId("value-Proposal")).toHaveTextContent("$30,000 USD");
    expect(screen.getByTestId("expected-Proposal")).toHaveTextContent("$12,000 USD");
    expect(screen.getByTestId("value-Won")).toHaveTextContent("$5,000 USD");
  });
});

describe("R-PIPE-5 add a deal in a column", () => {
  it("opens the form at that column's stage", async () => {
    await open();
    await userEvent.setup().click(screen.getByRole("button", { name: "Add deal to Negotiation" }));
    const panel = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(panel).getByLabelText(/^Stage/)).toHaveValue("Negotiation");
    expect(within(panel).getByLabelText(/^Probability/)).toHaveValue("70");
  });
});

describe("R-PIPE-7 keyboard dragging", () => {
  it("cards can be focused and say how to move them", async () => {
    await open();
    const card = screen.getByTestId("card-1");
    expect(card).toHaveAttribute("tabindex", "0");
    expect(card).toHaveAttribute("aria-label", expect.stringContaining("Press space to pick up"));
  });
});
