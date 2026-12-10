import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { makeQueryClient } from "../App";
import type { Board, Contact, Deal } from "../api/types";
import { ToastProvider } from "../components/Toast";
import { boardTotals, columnWithTotals } from "../lib/board";
import { STAGES, STAGE_PROBABILITY, type Stage } from "../lib/stages";

export function renderApp(ui: ReactElement, route = "/") {
  const client = makeQueryClient();
  const result = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { ...result, client };
}

type Handler = (url: string, init?: RequestInit) => unknown | Promise<unknown>;

/** Replace fetch with a table of "METHOD /path" handlers returning JSON. */
export function mockFetch(routes: Record<string, Handler>) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = String(url).replace(/^\/api/, "");
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const handler = routes[`${method} ${path}`];
    if (!handler) throw new Error(`No mock for ${method} ${path}`);
    const result = await handler(path, init);
    if (result instanceof Response) return result;
    return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}

export function deal(id: number, name: string, stage: Stage, valueDollars: number, extra: Partial<Deal> = {}): Deal {
  const probability = extra.probability ?? STAGE_PROBABILITY[stage];
  return {
    id,
    name,
    organization_id: null,
    organization_name: null,
    contact_id: null,
    contact_name: null,
    stage,
    value_cents: valueDollars * 100,
    probability,
    expected_revenue_cents: Math.round((valueDollars * 100 * probability) / 100),
    close_date: "2026-04-01",
    position: id * 1000,
    late: false,
    created_by_name: "Sample data",
    updated_by_name: "Sample data",
    ...extra,
  };
}

export function boardOf(deals: Deal[]): Board {
  const columns = STAGES.map((stage) =>
    columnWithTotals(
      stage,
      deals.filter((d) => d.stage === stage),
    ),
  );
  return { stages: columns, totals: boardTotals(columns) };
}

export function contact(id: number, name: string, status: Contact["status"]): Contact {
  return {
    id,
    name,
    status,
    email: null,
    phone: null,
    job_title: null,
    organization_id: null,
    organization_name: null,
    created_by_name: "Sample data",
    updated_by_name: "Sample data",
  };
}
