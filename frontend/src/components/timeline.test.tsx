import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import type { Activity } from "../api/types";
import { activity, daysFromToday, refusal } from "../test/records";
import { contact, deal, mockFetch, renderApp } from "../test/utils";
import { Timeline } from "./Timeline";

afterEach(() => vi.unstubAllGlobals());

type Routes = Parameters<typeof mockFetch>[0];

/** A deal page whose timeline is read afresh from `timeline` on every load. */
function openDeal(timeline: Activity[], routes: Routes = {}) {
  const page = deal(7, "Fleet renewal", "Proposal", 12_400, { contact_id: 4, contact_name: "Ada" });
  const api = mockFetch({ "GET /deals/7": () => ({ ...page, timeline }), ...routes });
  renderApp(<AppRoutes />, "/deals/7");
  return api;
}

const call = activity(1, { type: "call", description: "Talked pricing", deal_id: 7 });

// No pause between key presses: with one, filling a whole form takes over a second.
async function fillDate(label: RegExp, value: string) {
  const user = userEvent.setup({ delay: null });
  const input = screen.getByLabelText(label);
  await user.clear(input);
  if (value) await user.type(input, value);
}

describe("R-WHO-6 timeline authors", () => {
  it("names who added each entry, stage changes too", async () => {
    openDeal([
      activity(2, { kind: "stage_change", description: "Moved from New to Won", created_by_name: "Ben Builder" }),
      { ...call, created_by_name: "Ada Admin" },
    ]);
    expect(await screen.findByText("Added by Ben Builder")).toBeInTheDocument();
    expect(screen.getByText("Added by Ada Admin")).toBeInTheDocument();
  });
});

describe("R-DET-4 timeline", () => {
  it("keeps the server's newest-first order and protects stage changes", async () => {
    openDeal([
      activity(2, {
        kind: "stage_change",
        description: "Moved from Qualified to Proposal",
        occurred_at: "2026-03-20T08:00:00",
      }),
      call,
    ]);
    const stageChange = await screen.findByText("Moved from Qualified to Proposal");
    const note = screen.getByText("Talked pricing");
    expect(stageChange.compareDocumentPosition(note)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText("15 Mar 2026, 10:30")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Delete / })).toHaveLength(1);
  });

  it("can link each entry to its contact", () => {
    renderApp(
      <Timeline
        items={[activity(3, { description: null, contact_id: 4, contact_name: "Ada" })]}
        showLinks="contact"
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: "Ada" })).toHaveAttribute("href", "/contacts/4");
    expect(screen.getByText("No description")).toBeInTheDocument();
  });
});

describe("R-DET-5 logging, editing and deleting activities", () => {
  it("logs an activity on a deal, linked to its main contact", async () => {
    const timeline: Activity[] = [];
    const { calls } = openDeal(timeline, {
      "POST /activities": () => {
        timeline.push(activity(9, { type: "email", description: "Sent the quote" }));
        return timeline[0];
      },
    });
    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    await user.selectOptions(screen.getByLabelText(/^Type/), "email");
    await user.type(screen.getByLabelText("Description"), "Sent the quote");
    await fillDate(/^When it happened/, "2026-03-18");
    await fillDate(/^Follow-up date/, "2026-03-25");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Sent the quote")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      type: "email",
      description: "Sent the quote",
      occurred_at: expect.stringMatching(/^2026-03-18T\d\d:\d\d:\d\d$/),
      follow_up_date: "2026-03-25",
      contact_id: 4,
      deal_id: 7,
    });
  });

  it("logs an activity on a contact", async () => {
    const { calls } = mockFetch({
      "GET /contacts/4": () => ({ ...contact(4, "Ada", "lead"), deals: [], timeline: [] }),
      "POST /activities": () => activity(9),
    });
    renderApp(<AppRoutes />, "/contacts/4");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      type: "note",
      description: null,
      follow_up_date: null,
      contact_id: 4,
      deal_id: null,
    });
  });

  it("R-DATA-3 asks when it happened before saving", async () => {
    const { calls } = openDeal([]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    await fillDate(/^When it happened/, "");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose when it happened")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("keeps the panel open with the server's message when saving fails", async () => {
    openDeal([], { "POST /activities": () => refusal(422, "Choose a contact or a deal.") });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a contact or a deal.");
    expect(screen.getByRole("dialog", { name: "Log activity" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("edits an activity, keeping its time of day and links", async () => {
    const { calls } = openDeal([call], { "PATCH /activities/1": () => call });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit call" }));
    expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
    expect(screen.getByLabelText("Description")).toHaveValue("Talked pricing");
    await user.type(screen.getByLabelText("Description"), " and terms");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({
      type: "call",
      description: "Talked pricing and terms",
      occurred_at: "2026-03-15T10:30:00",
      follow_up_date: null,
    });
  });

  it("deletes an activity only after confirming", async () => {
    const timeline = [call];
    const { calls } = openDeal(timeline, {
      "DELETE /activities/1": () => {
        timeline.length = 0;
        return new Response(null, { status: 204 });
      },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete call" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Delete call" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this call?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("R-DET-6 follow-ups on the timeline", () => {
  it("marks a follow-up done and undoes it", async () => {
    const timeline = [activity(1, { follow_up_date: daysFromToday(-1) })];
    const setDone = (done: boolean) => () => {
      timeline[0] = { ...timeline[0], done };
      return timeline[0];
    };
    openDeal(timeline, { "POST /activities/1/done": setDone(true), "DELETE /activities/1/done": setDone(false) });
    const user = userEvent.setup();
    expect(await screen.findByText("1 day overdue")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark done" }));
    expect(await screen.findByText("Follow-up done")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("1 day overdue")).toBeInTheDocument();
  });
});
