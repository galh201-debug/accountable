import { vi } from "vitest";
import type { ChangeCard, CopilotEvent } from "../api/types";

/** A streamed reply, one event per line, cut into uneven chunks the way a network delivers it. */
export function ndjson(events: CopilotEvent[], { chunk = 7 } = {}): Response {
  const text = events.map((event) => JSON.stringify(event) + "\n").join("");
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let start = 0; start < bytes.length; start += chunk) controller.enqueue(bytes.slice(start, start + chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "application/x-ndjson" } });
}

/** A reply that sends its first events, then waits until the request is aborted. */
export function slowReply(signal: AbortSignal | null | undefined, first: CopilotEvent[] = []): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const abort = () => controller.error(new DOMException("Aborted", "AbortError"));
      for (const event of first) controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort);
    },
  });
  return new Response(body, { status: 200 });
}

export const history = (...messages: string[]): CopilotEvent => ({
  type: "history",
  messages: messages.map((content, n) => ({ role: n % 2 ? "assistant" : "user", content })),
});

export const answer = (text: string): CopilotEvent[] => [{ type: "answer", text }, history("q", text)];

export const MOVE_CARD: ChangeCard = {
  tool: "move_deal",
  arguments: { deal_id: 1, stage: "Won" },
  title: "Move Acme renewal to Won?",
  fields: [{ label: "Stage", from: "Proposal", to: "Won", mono: false }],
  effects: ["Probability: from 40% to 100%", "The close date becomes today"],
  call_id: "c0",
};

type Reply = (body: Record<string, unknown>, signal: AbortSignal | null | undefined) => Response;

/**
 * Replace fetch: GET /api/copilot answers `status`, each POST takes the next reply in order.
 * Returns the bodies the posts sent.
 */
export function copilotServer(replies: Reply[], status = { ready: true, model: "openrouter/free" }) {
  const posts: { path: string; body: Record<string, unknown> }[] = [];
  const queue = [...replies];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") return Response.json(url === "/api/copilot" ? status : {});
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    posts.push({ path: url, body });
    const reply = queue.shift();
    if (!reply) throw new Error(`No reply left for ${url}`);
    return reply(body, init?.signal);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { posts, fetchMock };
}
