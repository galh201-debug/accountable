import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../../App";
import type { ContactDetail, DealDetail } from "../../api/types";
import { activity, organizationDetail, refusal } from "../../test/records";
import { contact, deal, mockFetch, renderApp } from "../../test/utils";

afterEach(() => vi.unstubAllGlobals());

const pickers = { "GET /organizations": () => [organizationDetail()], "GET /contacts": () => [] };

const ada: ContactDetail = {
  ...contact(4, "Ada Lovelace", "customer"),
  email: "ada@cobalt.com",
  job_title: "Head of Ops",
  organization_id: 1,
  organization_name: "Cobalt",
  deals: [deal(7, "Fleet renewal", "Proposal", 12_400, { late: true })],
  timeline: [activity(1, { contact_id: 4, deal_id: 7, deal_name: "Fleet renewal" })],
};

const renewal: DealDetail = {
  ...deal(7, "Fleet renewal", "Proposal", 12_400, {
    organization_id: 1,
    organization_name: "Cobalt",
    contact_id: 4,
    contact_name: "Ada Lovelace",
    close_date: "2026-01-10",
    late: true,
  }),
  timeline: [],
};

/** The label and value of one entry in the page's key facts. */
const fact = (label: string) => screen.getByText(label, { selector: "dt" }).parentElement;

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("R-WHO-6 who added it and who last changed it", () => {
  const names = { created_by_name: "Ada Admin", updated_by_name: "Ben Builder" };

  it.each([
    ["/organizations/1", "Cobalt", organizationDetail(names)],
    ["/contacts/4", "Ada Lovelace", { ...ada, ...names }],
    ["/deals/7", "Fleet renewal", { ...renewal, ...names }],
  ])("%s names them both", async (address, title, record) => {
    mockFetch({ [`GET ${address}`]: () => record });
    renderApp(<AppRoutes />, address);
    await heading(title);
    expect(fact("Added by")).toHaveTextContent("Ada Admin");
    expect(fact("Last changed by")).toHaveTextContent("Ben Builder");
  });
});

describe("R-DET-1 organization page", () => {
  const cobalt = organizationDetail({
    contact_count: 2,
    deal_count: 1,
    contacts: [{ ...contact(4, "Ada Lovelace", "customer"), job_title: "Head of Ops" }, contact(5, "Grace", "lead")],
    deals: [deal(7, "Fleet renewal", "Proposal", 12_400, { late: true })],
  });

  it("shows details and links to its contacts and deals", async () => {
    mockFetch({ "GET /organizations/1": () => cobalt });
    renderApp(<AppRoutes />, "/organizations/1");
    await heading("Cobalt");
    expect(fact("Website")).toHaveTextContent("cobalt.com");
    expect(fact("Notes")).toHaveTextContent("Renews in spring");
    expect(screen.getByRole("link", { name: /Ada Lovelace.*Head of Ops/ })).toHaveAttribute("href", "/contacts/4");
    expect(screen.getByRole("link", { name: /Grace.*No job title/ })).toHaveAttribute("href", "/contacts/5");
    const dealLink = screen.getByRole("link", { name: /Fleet renewal/ });
    expect(dealLink).toHaveAttribute("href", "/deals/7");
    expect(dealLink).toHaveTextContent("$12,400 USD · Late");
  });

  it("says when fields and linked records are missing", async () => {
    mockFetch({
      "GET /organizations/1": () => organizationDetail({ website: null, industry: null, notes: null }),
    });
    renderApp(<AppRoutes />, "/organizations/1");
    await heading("Cobalt");
    expect(fact("Website")).toHaveTextContent("Not set");
    expect(screen.getByText("No contacts yet.")).toBeInTheDocument();
    expect(screen.getByText("No deals yet.")).toBeInTheDocument();
  });

  it("adds a contact already linked to this organization", async () => {
    const { calls } = mockFetch({ ...pickers, "GET /organizations/1": () => cobalt, "POST /contacts": () => ({}) });
    renderApp(<AppRoutes />, "/organizations/1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add contact" }));
    const form = screen.getByRole("dialog", { name: "Add contact" });
    await within(form).findByRole("option", { name: "Cobalt" });
    await user.type(within(form).getByLabelText(/^Name/), "Linus");
    await user.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ name: "Linus", organization_id: 1 });
  });

  it("edits the organization and shows the new name", async () => {
    let current = cobalt;
    mockFetch({
      "GET /organizations/1": () => current,
      "PATCH /organizations/1": () => {
        current = { ...cobalt, name: "Cobalt Labs" };
        return current;
      },
    });
    renderApp(<AppRoutes />, "/organizations/1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText(/^Name/), " Labs");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await heading("Cobalt Labs")).toBeInTheDocument();
  });

  it("R-TBL-5 deleting says what is kept, then returns to the list", async () => {
    const { calls } = mockFetch({
      "GET /organizations/1": () => cobalt,
      "GET /organizations/1/delete-impact": () => ({ contacts: 2, deals: 1 }),
      "DELETE /organizations/1": () => new Response(null, { status: 204 }),
      "GET /organizations": () => [],
    });
    renderApp(<AppRoutes />, "/organizations/1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete Cobalt?" });
    expect(await within(dialog).findByText(/2 contacts and 1 deal will be kept and unlinked/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await heading("Organizations")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it("keeps the dialog open with the server's message when deleting fails", async () => {
    mockFetch({
      "GET /organizations/1": () => cobalt,
      "GET /organizations/1/delete-impact": () => refusal(500, "No counts."),
      "DELETE /organizations/1": () => refusal(500, "The database is locked."),
    });
    renderApp(<AppRoutes />, "/organizations/1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText("Could not check the linked records.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("The database is locked.");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("R-DET-2 contact page", () => {
  it("shows details, organization, deals and the timeline", async () => {
    mockFetch({ "GET /contacts/4": () => ada });
    renderApp(<AppRoutes />, "/contacts/4");
    await heading("Ada Lovelace");
    expect(fact("Email")).toHaveTextContent("ada@cobalt.com");
    // A long address wraps after the "@", not in the middle of a word.
    expect(fact("Email")?.querySelector("wbr")?.previousSibling?.textContent).toBe("ada@");
    expect(fact("Status")).toHaveTextContent("customer");
    expect(fact("Phone")).toHaveTextContent("Not set");
    expect(screen.getByRole("link", { name: "Cobalt" })).toHaveAttribute("href", "/organizations/1");
    expect(screen.getByRole("link", { name: /Fleet renewal.*Proposal/ })).toHaveAttribute("href", "/deals/7");
    expect(screen.getByRole("link", { name: "Fleet renewal" })).toHaveAttribute("href", "/deals/7");
    expect(screen.getByText("Activity 1")).toBeInTheDocument();
  });

  it("edits the contact in a side panel", async () => {
    const { calls } = mockFetch({ ...pickers, "GET /contacts/4": () => ada, "PATCH /contacts/4": () => ada });
    renderApp(<AppRoutes />, "/contacts/4");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const form = screen.getByRole("dialog", { name: "Edit contact" });
    await within(form).findByRole("option", { name: "Cobalt" });
    await user.type(within(form).getByLabelText("Phone"), "555-0100");
    await user.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ phone: "555-0100" });
  });

  it("R-DATA-5 deleting warns about activities and returns to the list", async () => {
    mockFetch({
      "GET /contacts/4": () => ada,
      "GET /contacts/4/delete-impact": () => ({ activities: 1, deals_cleared: 1 }),
      "DELETE /contacts/4": () => new Response(null, { status: 204 }),
      "GET /contacts": () => [],
    });
    renderApp(<AppRoutes />, "/contacts/4");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText(/1 activity will be deleted. 1 deal will be kept/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await heading("Contacts")).toBeInTheDocument();
  });

  it("R-QA-4 says when the server can't be reached", async () => {
    mockFetch({
      "GET /contacts/4": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    renderApp(<AppRoutes />, "/contacts/4");
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server");
  });
});

describe("R-DET-3 deal page", () => {
  it("shows the figures, a late close date and links to organization and contact", async () => {
    mockFetch({ "GET /deals/7": () => renewal });
    renderApp(<AppRoutes />, "/deals/7");
    await heading("Fleet renewal");
    expect(fact("Value")).toHaveTextContent("$12,400 USD");
    expect(fact("Probability")).toHaveTextContent("40%");
    expect(fact("Expected revenue")).toHaveTextContent("$4,960 USD");
    expect(fact("Expected close")).toHaveTextContent("10 Jan 2026Late");
    expect(screen.getByRole("link", { name: "Cobalt" })).toHaveAttribute("href", "/organizations/1");
    expect(screen.getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/4");
    expect(screen.getByText("Nothing here yet")).toBeInTheDocument();
  });

  it("says when there is no organization, contact or close date", async () => {
    mockFetch({ "GET /deals/8": () => ({ ...deal(8, "Loose end", "New", 100, { close_date: null }), timeline: [] }) });
    renderApp(<AppRoutes />, "/deals/8");
    await heading("Loose end");
    expect(fact("Organization")).toHaveTextContent("No organization");
    expect(fact("Main contact")).toHaveTextContent("Not set");
    expect(fact("Expected close")).toHaveTextContent("No date");
    expect(fact("Expected close")).not.toHaveTextContent("Late");
  });

  it("edits the deal in a side panel", async () => {
    const { calls } = mockFetch({ ...pickers, "GET /deals/7": () => renewal, "PATCH /deals/7": () => renewal });
    renderApp(<AppRoutes />, "/deals/7");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const form = screen.getByRole("dialog", { name: "Edit deal" });
    expect(within(form).getByLabelText(/^Value/)).toHaveValue("12400.00");
    await user.selectOptions(within(form).getByLabelText(/^Stage/), "Won");
    await user.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ stage: "Won", probability: 100 });
  });

  it("deleting returns to the deals list", async () => {
    mockFetch({
      "GET /deals/7": () => renewal,
      "GET /deals/7/delete-impact": () => ({ activities: 3 }),
      "DELETE /deals/7": () => new Response(null, { status: 204 }),
      "GET /deals": () => [],
    });
    renderApp(<AppRoutes />, "/deals/7");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByText("3 activities will be deleted.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await heading("Deals")).toBeInTheDocument();
  });
});
