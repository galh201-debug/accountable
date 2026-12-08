import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { countOf } from "../lib/format";
import { activity, daysFromToday, refusal } from "../test/records";
import { boardOf, deal, mockFetch, renderApp } from "../test/utils";

afterEach(() => vi.unstubAllGlobals());

const fleet = deal(7, "Fleet renewal", "Proposal", 12_400);
const call = activity(1, { type: "call", deal_id: 7, follow_up_date: daysFromToday(2) });

function openDealWithRefusals() {
  mockFetch({
    "GET /deals/7": () => ({ ...fleet, timeline: [call] }),
    "POST /activities/1/done": () => refusal(500, "The server said no."),
    "DELETE /activities/1": () => refusal(500, "The server said no."),
  });
  renderApp(<AppRoutes />, "/deals/7");
}

describe("R-DET-5 a refused change says so", () => {
  it("after marking a follow-up done", async () => {
    openDealWithRefusals();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Mark done" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The server said no.");
  });

  it("after deleting an activity", async () => {
    openDealWithRefusals();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete call" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The server said no.");
  });
});

describe("R-PIPE-6 opening a card", () => {
  it("opens the deal with Enter", async () => {
    mockFetch({ "GET /pipeline": () => boardOf([fleet]), "GET /deals/7": () => ({ ...fleet, timeline: [] }) });
    renderApp(<AppRoutes />, "/pipeline");
    (await screen.findByTestId("card-7")).focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(await screen.findByRole("heading", { name: "Fleet renewal" })).toBeInTheDocument();
  });
});

describe("counts in words", () => {
  it("uses the singular for one only", () => {
    expect([0, 1, 2].map((n) => countOf(n, "deal"))).toEqual(["0 deals", "1 deal", "2 deals"]);
  });
});
