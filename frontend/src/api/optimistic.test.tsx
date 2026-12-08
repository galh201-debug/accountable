import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { makeQueryClient } from "../App";
import { boardOf, deal, mockFetch } from "../test/utils";
import { useMoveDeal } from "./hooks";
import type { Board } from "./types";

function setup(routes: Parameters<typeof mockFetch>[0]) {
  const client = makeQueryClient();
  const initial = boardOf([deal(1, "a", "Proposal", 1000), deal(2, "b", "New", 2000)]);
  client.setQueryData(["pipeline"], initial);
  mockFetch(routes);
  const onError = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useMoveDeal(onError), { wrapper });
  return { client, initial, hook, onError };
}

const stageOf = (client: ReturnType<typeof makeQueryClient>, id: number) =>
  client
    .getQueryData<Board>(["pipeline"])!
    .stages.flatMap((c) => c.deals)
    .find((d) => d.id === id)!.stage;

describe("R-PIPE-4 optimistic move", () => {
  it("updates the board before the server replies", async () => {
    let reply!: (value: unknown) => void;
    const pending = new Promise((resolve) => (reply = resolve));
    const { client, hook } = setup({
      "POST /deals/1/move": () => pending,
      "GET /pipeline": () => boardOf([deal(1, "a", "Negotiation", 1000)]),
      "GET /dashboard": () => ({}),
    });
    act(() => hook.result.current.mutate({ id: 1, stage: "Negotiation", beforeId: null }));
    await waitFor(() => expect(stageOf(client, 1)).toBe("Negotiation"));
    expect(client.getQueryData<Board>(["pipeline"])!.totals.expected_revenue_cents).toBe(70_000 + 10_000);
    await act(async () => reply(boardOf([deal(1, "a", "Negotiation", 1000)])));
  });

  it("rolls the card back and shows an error when the server rejects the move", async () => {
    const { client, hook, onError, initial } = setup({
      "POST /deals/1/move": () => new Response(JSON.stringify({ detail: "No can do", fields: {} }), { status: 500 }),
    });
    // After the failure the screen refetches; keep the old board there so the check is about the rollback.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? new Response(JSON.stringify({ detail: "No can do", fields: {} }), { status: 500 })
          : new Response(JSON.stringify(initial), { status: 200 }),
      ),
    );
    act(() => hook.result.current.mutate({ id: 1, stage: "Won", beforeId: null }));
    await waitFor(() => expect(onError).toHaveBeenCalledWith("No can do"));
    expect(stageOf(client, 1)).toBe("Proposal");
    expect(client.getQueryData<Board>(["pipeline"])!.totals).toEqual(initial.totals);
  });

  it("R-QA-4 says the server can't be reached when the network is down", async () => {
    const { hook, onError } = setup({});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    act(() => hook.result.current.mutate({ id: 1, stage: "Won", beforeId: null }));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onError.mock.calls[0][0]).toMatch(/can't reach the server/i);
  });
});
