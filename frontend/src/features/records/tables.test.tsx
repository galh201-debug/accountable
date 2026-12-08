import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contact, deal, mockFetch, renderApp } from "../../test/utils";
import { ContactsPage, DealsPage, OrganizationsPage } from "./ListPages";

afterEach(() => vi.unstubAllGlobals());

const org = (id: number, name: string, industry: string, contacts = 0, deals = 0) => ({
  id,
  name,
  industry,
  website: null,
  notes: null,
  contact_count: contacts,
  deal_count: deals,
});

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

async function organizations(
  rows = [
    org(1, "Cobalt", "Software", 3, 1),
    org(2, "Atlas", "Finance", 1, 2),
    org(3, "Meridian", "Manufacturing", 2, 0),
  ],
) {
  mockFetch({ "GET /organizations": () => rows });
  renderApp(<OrganizationsPage />);
  await screen.findByText("Cobalt");
}

describe("R-TBL-1 sorting", () => {
  it("sorts by a heading on click and reverses on the second click", async () => {
    await organizations();
    expect(names()).toEqual(["Atlas", "Cobalt", "Meridian"]); // starts sorted by name
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Industry" }));
    expect(names()).toEqual(["Atlas", "Meridian", "Cobalt"]); // Finance, Manufacturing, Software
    await user.click(screen.getByRole("button", { name: "Industry" }));
    expect(names()).toEqual(["Cobalt", "Meridian", "Atlas"]);
    expect(screen.getByRole("columnheader", { name: /industry/i })).toHaveAttribute("aria-sort", "descending");
  });

  it("sorts numbers as numbers", async () => {
    await organizations();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Deals" }));
    expect(names()).toEqual(["Meridian", "Cobalt", "Atlas"]); // 0, 1, 2
  });

  it("has edit and delete on every row, labelled for screen readers", async () => {
    await organizations();
    for (const name of ["Cobalt", "Atlas", "Meridian"]) {
      expect(screen.getByRole("button", { name: `Edit ${name}` })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: `Delete ${name}` })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Add organization" })).toBeInTheDocument();
  });
});

describe("R-TBL-2 search", () => {
  it("narrows the rows as the user types, on any visible column", async () => {
    await organizations();
    const user = userEvent.setup();
    const box = screen.getByRole("searchbox", { name: /search organizations/i });
    await user.type(box, "soft");
    expect(names()).toEqual(["Cobalt"]); // matched on industry "Software"
    await user.clear(box);
    await user.type(box, "ATL");
    expect(names()).toEqual(["Atlas"]);
  });
});

describe("R-TBL-7 empty and no-match states", () => {
  it("shows a message and an Add button for an empty table", async () => {
    mockFetch({ "GET /organizations": () => [] });
    renderApp(<OrganizationsPage />);
    expect(await screen.findByText("No organizations yet")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /add organization/i }).length).toBeGreaterThanOrEqual(2); // header and empty state
  });

  it("says nothing matches when a search finds nothing", async () => {
    await organizations();
    await userEvent.setup().type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("R-TBL-3 contacts status filter", () => {
  it("shows only the chosen status, combined with search", async () => {
    mockFetch({
      "GET /contacts": () => [
        contact(1, "Ada Lead", "lead"),
        contact(2, "Bo Qualified", "qualified"),
        contact(3, "Cy Customer", "customer"),
        contact(4, "Di Lead", "lead"),
      ],
    });
    renderApp(<ContactsPage />);
    await screen.findByText("Ada Lead");
    const user = userEvent.setup();
    expect(names()).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "Lead" }));
    expect(names()).toEqual(["Ada Lead", "Di Lead"]);
    expect(screen.getByRole("button", { name: "Lead" })).toHaveAttribute("aria-pressed", "true");
    await user.type(screen.getByRole("searchbox"), "di");
    expect(names()).toEqual(["Di Lead"]);
    await user.clear(screen.getByRole("searchbox"));
    await user.click(screen.getByRole("button", { name: "Customer" }));
    expect(names()).toEqual(["Cy Customer"]);
    await user.click(screen.getByRole("button", { name: "All" }));
    expect(names()).toHaveLength(4);
  });
});

describe("R-TBL-6 deals table and the Late tag", () => {
  it("shows the Late tag and a Raspberry date on late open deals only", async () => {
    mockFetch({
      "GET /deals": () => [
        deal(1, "On time", "Proposal", 1000),
        deal(2, "Running late", "Proposal", 2000, { late: true, close_date: "2026-01-05" }),
      ],
    });
    renderApp(<DealsPage />);
    await screen.findByText("Running late");
    const rows = screen.getAllByRole("row").slice(1);
    const late = rows.find((r) => within(r).queryByText("Running late"))!;
    const onTime = rows.find((r) => within(r).queryByText("On time"))!;
    expect(within(late).getByText("Late")).toBeInTheDocument();
    expect(within(late).getByText("5 Jan 2026")).toHaveClass("date-late");
    expect(within(onTime).queryByText("Late")).not.toBeInTheDocument();
  });

  it("has the columns name, organization, main contact, stage, value, probability and close date", async () => {
    mockFetch({ "GET /deals": () => [deal(1, "D", "Negotiation", 12400)] });
    renderApp(<DealsPage />);
    await screen.findByText("D");
    const headings = screen.getAllByRole("columnheader").map((h) => h.textContent?.trim());
    expect(headings.slice(0, 7)).toEqual([
      "Name",
      "Organization",
      "Main contact",
      "Stage",
      "Value",
      "Probability",
      "Expected close",
    ]);
    expect(screen.getByText("$12,400 USD")).toBeInTheDocument();
    expect(screen.getByText("70%")).toBeInTheDocument();
    expect(screen.getByText("Negotiation")).toBeInTheDocument();
  });

  it("searches by stage name", async () => {
    mockFetch({ "GET /deals": () => [deal(1, "A", "Proposal", 1), deal(2, "B", "Won", 1)] });
    renderApp(<DealsPage />);
    await screen.findByText("A");
    await userEvent.setup().type(screen.getByRole("searchbox"), "won");
    expect(names()).toEqual(["B"]);
  });
});

describe("R-QA-4 loading and error states", () => {
  it("shows a loading state first", () => {
    mockFetch({ "GET /deals": () => new Promise(() => {}) });
    renderApp(<DealsPage />);
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });

  it("says what happened and offers a retry when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    renderApp(<DealsPage />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/can't reach the server/i);
    expect(within(alert).getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("shows the server's own message on an error response", async () => {
    mockFetch({
      "GET /deals": () => new Response(JSON.stringify({ detail: "Database is locked", fields: {} }), { status: 500 }),
    });
    renderApp(<DealsPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Database is locked"));
  });
});

describe("R-TBL-5 delete confirmation", () => {
  it("asks first and says what happens to linked records, using the server's counts", async () => {
    const { calls } = mockFetch({
      "GET /organizations": () => [org(1, "Cobalt", "Software", 3, 2)],
      "GET /organizations/1/delete-impact": () => ({ contacts: 3, deals: 2 }),
    });
    renderApp(<OrganizationsPage />);
    await screen.findByText("Cobalt");
    await userEvent.setup().click(screen.getByRole("button", { name: "Delete Cobalt" }));
    const dialog = await screen.findByRole("dialog", { name: /delete cobalt/i });
    expect(await within(dialog).findByText(/3 contacts and 2 deals will be kept and unlinked/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false); // nothing deleted until confirmed
    expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveClass("btn-danger");
  });

  it("Cancel closes the dialog without deleting", async () => {
    const { calls } = mockFetch({
      "GET /organizations": () => [org(1, "Cobalt", "Software")],
      "GET /organizations/1/delete-impact": () => ({ contacts: 0, deals: 0 }),
    });
    renderApp(<OrganizationsPage />);
    await screen.findByText("Cobalt");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Delete Cobalt" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });
});
