import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "../../App";
import { setApiAuth } from "../../api/client";
import type { CopilotEvent } from "../../api/types";
import { answer, copilotServer, history, MOVE_CARD, ndjson, slowReply } from "../../test/copilot";
import { SESSION_ENDED, streamCopilot } from "./stream";
import { CANCELLED, STOPPED, useCopilotState } from "./useCopilot";

afterEach(() => {
  vi.unstubAllGlobals();
  setApiAuth({ token: async () => null, rejected: async () => {} });
});

async function collect(path: "" | "/confirm" = "", signal = new AbortController().signal) {
  const events: CopilotEvent[] = [];
  await streamCopilot(path, { message: "Hi" }, (event) => events.push(event), signal);
  return events;
}

describe("the stream", () => {
  it("R-COP-9 reads each event, even when lines arrive in pieces, and sends the token", async () => {
    setApiAuth({ token: async () => "token-1", rejected: async () => {} });
    const events: CopilotEvent[] = [{ type: "step", id: "s1", words: "Reading the pipeline" }, ...answer("Done")];
    const { fetchMock } = copilotServer([() => ndjson(events, { chunk: 5 })]);
    expect(await collect()).toEqual(events);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-1");
  });

  it("R-COP-20 an ended session says so and signs out", async () => {
    const rejected = vi.fn(async () => {});
    setApiAuth({ token: async () => "old", rejected });
    copilotServer([() => new Response(JSON.stringify({ detail: "You are not signed in." }), { status: 401 })]);
    expect(await collect()).toEqual([{ type: "problem", kind: "session_ended", message: SESSION_ENDED }]);
    expect(rejected).toHaveBeenCalled();
  });

  it("R-COP-20 a refused request shows the server's words", async () => {
    copilotServer([() => Response.json({ detail: "Nothing is waiting for confirmation." }, { status: 409 })]);
    expect((await collect("/confirm"))[0]).toMatchObject({ message: "Nothing is waiting for confirmation." });
    copilotServer([() => new Response("oops", { status: 500 })]);
    expect((await collect())[0]).toMatchObject({ message: "The Copilot couldn't answer. Try again." });
  });

  it("R-COP-20 a server that can't be reached, or a reply cut short, is a problem", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect((await collect())[0]).toMatchObject({ kind: "unreachable_server" });
    copilotServer([() => ndjson([{ type: "step", id: "s1", words: "Reading" }])]);
    expect((await collect()).at(-1)).toMatchObject({ kind: "other" });
  });

  it("R-COP-24 Stop ends it without a problem", async () => {
    const stop = new AbortController();
    copilotServer([(_body, signal) => slowReply(signal, [{ type: "step", id: "s1", words: "Reading" }])]);
    const events: CopilotEvent[] = [];
    const done = streamCopilot("", {}, (event) => events.push(event), stop.signal);
    await waitFor(() => expect(events).toHaveLength(1));
    stop.abort();
    await done;
    expect(events.map((e) => e.type)).toEqual(["step"]);
  });
});

function renderCopilot() {
  const client = makeQueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useCopilotState(), { wrapper }), invalidate };
}

const kinds = (items: { kind: string }[]) => items.map((i) => i.kind);

describe("the conversation state", () => {
  it("R-COP-9 shows steps that finish, then the answer, and sends the history with the next message", async () => {
    const { posts } = copilotServer([
      () =>
        ndjson([
          { type: "step", id: "s1", words: "Reading the deals" },
          { type: "step_done", id: "s1", words: "Read 3 deals" },
          { type: "step", id: "s2", words: "Reading a deal" },
          { type: "step_failed", id: "s2", reason: "Deal not found" },
          ...answer("Three deals."),
        ]),
      () => ndjson(answer("Again.")),
    ]);
    const { result } = renderCopilot();
    act(() => result.current.send("  Which deals close this month?  "));
    expect(result.current.running).toBe(true);
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(kinds(result.current.items)).toEqual(["user", "step", "step", "answer"]);
    expect(result.current.items[1]).toMatchObject({ words: "Read 3 deals", state: "done" });
    expect(result.current.items[2]).toMatchObject({ state: "failed", reason: "Deal not found" });
    expect(posts[0].body).toEqual({ message: "Which deals close this month?", history: [] });
    act(() => result.current.send("And next month?"));
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(posts[1].body.history).toEqual([
      { role: "user", content: "q" },
      { role: "assistant", content: "Three deals." },
    ]);
  });

  it("R-COP-12 Confirm sends the card back and updates the open pages after the change", async () => {
    const { posts } = copilotServer([
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () => ndjson([{ type: "card_result", status: "done", message: "Done." }, ...answer("Moved.")]),
    ]);
    const { result, invalidate } = renderCopilot();
    act(() => result.current.send("Move it"));
    await waitFor(() => expect(kinds(result.current.items)).toContain("card"));
    const card = result.current.items.find((i) => i.kind === "card")!;
    expect(card).toMatchObject({ state: "waiting" });
    act(() => result.current.confirm(card.id));
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(posts[1]).toEqual({
      path: "/api/copilot/confirm",
      body: { card: MOVE_CARD, history: [{ role: "user", content: "Move it" }] },
    });
    expect(result.current.items.find((i) => i.id === card.id)).toMatchObject({ state: "done", message: "Done." });
    expect(invalidate).toHaveBeenCalled();
  });

  it("R-COP-26 Cancel changes nothing, and a new message cancels a waiting card", async () => {
    copilotServer([
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () => ndjson(answer("OK")),
    ]);
    const { result } = renderCopilot();
    act(() => result.current.send("Move it"));
    await waitFor(() => expect(result.current.running).toBe(false));
    act(() => result.current.cancel(result.current.items[1].id));
    expect(result.current.items[1]).toMatchObject({ state: "cancelled", message: CANCELLED });
    act(() => result.current.send("Move it again"));
    await waitFor(() => expect(result.current.running).toBe(false));
    act(() => result.current.send("Something else"));
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(result.current.items[3]).toMatchObject({ kind: "card", state: "cancelled", message: CANCELLED });
  });

  it("R-COP-20 Try again sends the same message from the same point", async () => {
    const { posts } = copilotServer([
      () => ndjson([{ type: "problem", kind: "minute_limit", message: "Wait a minute." }, history("Hi")]),
      () => ndjson(answer("Hello")),
    ]);
    const { result } = renderCopilot();
    act(() => result.current.send("Hi"));
    await waitFor(() => expect(kinds(result.current.items)).toEqual(["user", "problem"]));
    act(() => result.current.retry(result.current.items[1].id));
    await waitFor(() => expect(kinds(result.current.items)).toEqual(["user", "answer"]));
    expect(posts[1].body).toEqual({ message: "Hi", history: [] });
  });

  it("R-COP-20 no Try again after a confirmed change", async () => {
    copilotServer([
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () =>
        ndjson([
          { type: "card_result", status: "done", message: "Done." },
          { type: "problem", kind: "timeout", message: "Too slow." },
          history("Move it"),
        ]),
    ]);
    const { result } = renderCopilot();
    act(() => result.current.send("Move it"));
    await waitFor(() => expect(result.current.running).toBe(false));
    act(() => result.current.confirm(result.current.items[1].id));
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(result.current.items.at(-1)).toMatchObject({ kind: "problem", retry: null });
  });

  it("R-COP-24 Stop aborts the request and reads the pages again after a confirm", async () => {
    copilotServer([
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      (_body, signal) => slowReply(signal),
    ]);
    const { result, invalidate } = renderCopilot();
    act(() => result.current.send("Move it"));
    await waitFor(() => expect(result.current.running).toBe(false));
    act(() => result.current.confirm(result.current.items[1].id));
    expect(result.current.running).toBe(true);
    act(() => result.current.stop());
    await waitFor(() => expect(result.current.running).toBe(false));
    expect(result.current.items.at(-1)).toMatchObject({ kind: "note", text: STOPPED });
    expect(invalidate).toHaveBeenCalled();
  });

  it("R-COP-3 New chat clears the conversation and stops what runs", async () => {
    const { posts } = copilotServer([
      () => ndjson(answer("One")),
      (_body, signal) => slowReply(signal),
      () => ndjson(answer("Fresh")),
    ]);
    const { result } = renderCopilot();
    act(() => result.current.send("First"));
    await waitFor(() => expect(result.current.running).toBe(false));
    act(() => result.current.send("Second"));
    act(() => result.current.newChat());
    expect(result.current.items).toEqual([]);
    expect(result.current.running).toBe(false);
    act(() => result.current.send("Third"));
    await waitFor(() => expect(kinds(result.current.items)).toEqual(["user", "answer"]));
    expect(posts[2].body.history).toEqual([]);
  });
});
