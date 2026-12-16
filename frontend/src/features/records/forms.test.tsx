import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contactSchema, dealSchema, organizationSchema, toDealBody } from "../../lib/schemas";
import { deal, mockFetch, renderApp } from "../../test/utils";
import { ContactFormPanel, DealFormPanel, OrganizationFormPanel } from "./forms";

afterEach(() => vi.unstubAllGlobals());

const routes = {
  "GET /organizations": () => [{ id: 1, name: "Cobalt" }],
  "GET /contacts": () => [],
};

describe("R-DATA-3 required fields show next to the field", () => {
  it("organization: name", async () => {
    const { calls } = mockFetch(routes);
    renderApp(<OrganizationFormPanel onClose={() => {}} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/).closest(".field")).toHaveClass("invalid");
    expect(calls.some((c) => c.method === "POST")).toBe(false); // nothing sent
  });

  it("deal: name and value, with the value rule explained", async () => {
    mockFetch(routes);
    renderApp(<DealFormPanel onClose={() => {}} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(screen.getByText("Value is required")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Value/), "lots");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Enter an amount in dollars/)).toBeInTheDocument();
  });

  it("shows the server's message beside the field when the server rejects it", async () => {
    mockFetch({
      ...routes,
      "POST /organizations": () =>
        new Response(JSON.stringify({ detail: "Please fix the highlighted fields.", fields: { name: "Required" } }), {
          status: 422,
        }),
    });
    renderApp(<OrganizationFormPanel onClose={() => {}} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "Acme");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Required")).toBeInTheDocument();
  });
});

describe("R-TBL-4 add and edit in a side panel", () => {
  it("sends the new organization and closes the panel", async () => {
    const onClose = vi.fn();
    const { calls } = mockFetch({ ...routes, "POST /organizations": () => ({ id: 9 }) });
    renderApp(<OrganizationFormPanel onClose={onClose} />);
    const user = userEvent.setup();
    expect(screen.getByRole("dialog", { name: "Add organization" })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Name/), "  Acme  ");
    await user.type(screen.getByLabelText("Industry"), "Retail");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({
      name: "Acme",
      website: null,
      industry: "Retail",
      notes: null,
    });
  });

  it("edit starts with the record's values and sends a PATCH", async () => {
    const { calls } = mockFetch({ ...routes, "PATCH /contacts/4": () => ({ id: 4 }) });
    renderApp(
      <ContactFormPanel
        contact={{
          id: 4,
          name: "Ada",
          status: "qualified",
          email: "ada@x.com",
          phone: null,
          job_title: null,
          organization_id: null,
          organization_name: null,
          created_by_name: "Sample data",
          updated_by_name: "Sample data",
        }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Edit contact" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Ada");
    expect(screen.getByLabelText(/^Status/)).toHaveValue("qualified");
    await userEvent.setup().click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")!.path).toBe("/contacts/4");
  });

  it("a deal added in a column starts at that stage with its probability", async () => {
    const { calls } = mockFetch({ ...routes, "POST /deals": () => ({ id: 1 }) });
    renderApp(<DealFormPanel defaultStage="Negotiation" onClose={() => {}} />);
    expect(screen.getByLabelText(/^Stage/)).toHaveValue("Negotiation");
    expect(screen.getByLabelText(/^Probability/)).toHaveValue("70");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^Name/), "Big one");
    await user.type(screen.getByLabelText(/^Value/), "12400.50");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({
      name: "Big one",
      stage: "Negotiation",
      value_cents: 1_240_050,
      probability: 70,
    });
  });

  it("R-REC-2 changing the stage in the form resets the probability field", async () => {
    mockFetch(routes);
    renderApp(<DealFormPanel defaultStage="New" onClose={() => {}} />);
    const user = userEvent.setup();
    expect(screen.getByLabelText(/^Probability/)).toHaveValue("5");
    await user.selectOptions(screen.getByLabelText(/^Stage/), "Won");
    expect(screen.getByLabelText(/^Probability/)).toHaveValue("100");
  });

  it("has Save and Cancel, and closes on Cancel", async () => {
    const onClose = vi.fn();
    mockFetch(routes);
    renderApp(<OrganizationFormPanel onClose={onClose} />);
    await userEvent.setup().click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("R-DATA-3 form rules", () => {
  it("value must be a non-negative amount in dollars and cents", () => {
    const ok = (value: string) =>
      dealSchema.safeParse({
        name: "d",
        stage: "New",
        value,
        probability: "",
        close_date: "",
        organization_id: "",
        contact_id: "",
      }).success;
    expect(ok("12400")).toBe(true);
    expect(ok("12,400.50")).toBe(true);
    expect(ok("0")).toBe(true);
    expect(ok("-1")).toBe(false);
    expect(ok("12.345")).toBe(false);
    expect(ok("abc")).toBe(false);
  });

  it("probability must be a whole number from 0 to 100, or empty", () => {
    const ok = (probability: string) =>
      dealSchema.safeParse({
        name: "d",
        stage: "New",
        value: "1",
        probability,
        close_date: "",
        organization_id: "",
        contact_id: "",
      }).success;
    expect(ok("")).toBe(true);
    expect(ok("0")).toBe(true);
    expect(ok("100")).toBe(true);
    expect(ok("101")).toBe(false);
    expect(ok("-5")).toBe(false);
    expect(ok("12.5")).toBe(false);
  });

  it("email and website are checked loosely", () => {
    const contact = (email: string) =>
      contactSchema.safeParse({ name: "a", status: "lead", email, phone: "", job_title: "", organization_id: "" })
        .success;
    expect(contact("")).toBe(true);
    expect(contact("ada@company.com")).toBe(true);
    expect(contact("ada@company")).toBe(false);
    expect(contact("not an email")).toBe(false);
    const org = (website: string) =>
      organizationSchema.safeParse({ name: "a", website, industry: "", notes: "" }).success;
    expect(org("")).toBe(true);
    expect(org("company.com")).toBe(true);
    expect(org("https://www.company.com/about")).toBe(true);
    expect(org("company")).toBe(false);
    expect(org("two words.com")).toBe(false);
  });

  it("status and stage must come from the fixed lists", () => {
    expect(
      contactSchema.safeParse({
        name: "a",
        status: "prospect",
        email: "",
        phone: "",
        job_title: "",
        organization_id: "",
      }).success,
    ).toBe(false);
    expect(
      dealSchema.safeParse({
        name: "a",
        stage: "Dreaming",
        value: "1",
        probability: "",
        close_date: "",
        organization_id: "",
        contact_id: "",
      }).success,
    ).toBe(false);
  });

  it("money is converted to whole cents for the server", () => {
    const body = toDealBody({
      name: "d",
      stage: "New",
      value: "$1,234.56",
      probability: "",
      close_date: "",
      organization_id: "3",
      contact_id: "",
    });
    expect(body).toMatchObject({
      value_cents: 123_456,
      probability: null,
      organization_id: 3,
      contact_id: null,
      close_date: null,
    });
  });
});

describe("R-TBL-4 an edit panel shows the links the record already has", () => {
  const later =
    <T,>(value: T) =>
    () =>
      new Promise<T>((resolve) => setTimeout(() => resolve(value), 50));
  const slowLists = {
    "GET /organizations": later([{ id: 1, name: "Cobalt" }]),
    "GET /contacts": later([{ id: 2, name: "Dana" }]),
  };
  const linkedDeal = { ...deal(5, "Renewal", "New", 100), organization_id: 1, contact_id: 2 };

  it("when the lists arrive after the panel opens", async () => {
    mockFetch(slowLists);
    renderApp(<DealFormPanel deal={linkedDeal} onClose={() => {}} />);
    await screen.findByRole("option", { name: "Cobalt" });
    await screen.findByRole("option", { name: "Dana" });
    expect(screen.getByLabelText("Organization")).toHaveDisplayValue("Cobalt");
    expect(screen.getByLabelText("Main contact")).toHaveDisplayValue("Dana");
  });
});
