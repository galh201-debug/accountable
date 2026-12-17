import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { CardOutcome, ChangeCard, CopilotEvent } from "../../api/types";
import { streamCopilot } from "./stream";

export const CANCELLED = "Cancelled. Nothing was changed.";
export const STOPPED = "Stopped.";

export type CardState = "waiting" | "confirming" | "cancelled" | CardOutcome;

/** What the conversation shows, in order. */
export type Item =
  | { kind: "user"; id: number; text: string }
  | { kind: "step"; id: number; key: string; words: string; state: "running" | "done" | "failed"; reason?: string }
  | { kind: "answer"; id: number; text: string }
  | { kind: "card"; id: number; card: ChangeCard; state: CardState; message?: string }
  | { kind: "problem"; id: number; message: string; retry: string | null }
  | { kind: "note"; id: number; text: string };

type NewItem = Item extends infer I ? (I extends Item ? Omit<I, "id"> : never) : never;

export interface Copilot {
  items: Item[];
  running: boolean;
  open: boolean;
  draft: string;
  setOpen: (open: boolean) => void;
  setDraft: (text: string) => void;
  send: (text: string) => void;
  confirm: (id: number) => void;
  cancel: (id: number) => void;
  retry: (id: number) => void;
  stop: () => void;
  newChat: () => void;
}

interface Run {
  path: "" | "/confirm";
  body: Record<string, unknown>;
  /** The message Try again sends; null after a confirmed change, so a change is never made twice. */
  retry: string | null;
  cardId?: number;
}

/**
 * The conversation, kept above the pages so it survives moving between them and closing the panel (R-COP-1,
 * R-COP-3). It lives only in this tab: the backend keeps nothing, so `history` is sent with each message.
 */
export function useCopilotState(): Copilot {
  const client = useQueryClient();
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const history = useRef<unknown[]>([]);
  const controller = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const turns = useRef(0);
  // New chat starts a new generation; anything still arriving for an older one is dropped.
  const generation = useRef(0);

  const add = useCallback((item: NewItem) => {
    nextId.current += 1;
    const id = nextId.current;
    setItems((list) => [...list, { ...item, id } as Item]);
  }, []);

  const change = useCallback((match: (item: Item) => boolean, update: Partial<Item>) => {
    setItems((list) => list.map((item) => (match(item) ? ({ ...item, ...update } as Item) : item)));
  }, []);

  const run = useCallback(
    async ({ path, body, retry, cardId }: Run) => {
      const ctl = new AbortController();
      const gen = generation.current;
      controller.current = ctl;
      turns.current += 1;
      const turn = turns.current;
      setRunning(true);
      let nextHistory: unknown[] | null = null;
      let failed = false;

      const onEvent = (event: CopilotEvent) => {
        if (generation.current !== gen) return;
        if (event.type === "history") nextHistory = event.messages;
        else if (event.type === "problem") {
          failed = true;
          add({ kind: "problem", message: event.message, retry: event.kind === "session_ended" ? null : retry });
        } else showEvent(event, turn, cardId);
      };
      const showEvent = (event: CopilotEvent, turn: number, cardId?: number) => {
        const key = "id" in event ? `${turn}:${event.id}` : "";
        if (event.type === "step") add({ kind: "step", key, words: event.words, state: "running" });
        if (event.type === "step_done")
          change((i) => i.kind === "step" && i.key === key, {
            state: "done",
            ...(event.words && { words: event.words }),
          });
        if (event.type === "step_failed")
          change((i) => i.kind === "step" && i.key === key, { state: "failed", reason: event.reason });
        if (event.type === "card") add({ kind: "card", card: event.card, state: "waiting" });
        if (event.type === "answer") add({ kind: "answer", text: event.text });
        if (event.type === "card_result") {
          change((i) => i.id === cardId, { state: event.status, message: event.message });
          if (event.status === "done") void client.invalidateQueries(); // R-COP-12: open pages update
        }
      };

      await streamCopilot(path, body, onEvent, ctl.signal);
      if (generation.current !== gen) return;
      // A message that failed is sent again by Try again, so the conversation goes on from before it.
      if (nextHistory && !(failed && retry !== null)) history.current = nextHistory;
      if (ctl.signal.aborted) {
        add({ kind: "note", text: STOPPED });
        // R-COP-24: a confirmed change may still finish, so read the open pages again.
        if (cardId !== undefined) void client.invalidateQueries();
      }
      controller.current = null;
      setRunning(false);
    },
    [add, change, client],
  );

  const cancelWaiting = useCallback(
    (match: (item: Item) => boolean = () => true) =>
      change((i) => i.kind === "card" && i.state === "waiting" && match(i), { state: "cancelled", message: CANCELLED }),
    [change],
  );

  const send = useCallback(
    (text: string) => {
      const message = text.trim();
      if (!message || controller.current) return;
      cancelWaiting(); // R-COP-26
      add({ kind: "user", text: message });
      setDraft("");
      void run({ path: "", body: { message, history: history.current }, retry: message });
    },
    [add, cancelWaiting, run],
  );

  const confirm = useCallback(
    (id: number) => {
      const item = items.find((i) => i.id === id);
      if (item?.kind !== "card" || item.state !== "waiting" || controller.current) return;
      change((i) => i.id === id, { state: "confirming" });
      void run({ path: "/confirm", body: { card: item.card, history: history.current }, retry: null, cardId: id });
    },
    [items, change, run],
  );

  const retry = useCallback(
    (id: number) => {
      const item = items.find((i) => i.id === id);
      if (item?.kind !== "problem" || item.retry === null || controller.current) return;
      setItems((list) => list.filter((i) => i.id !== id));
      void run({ path: "", body: { message: item.retry, history: history.current }, retry: item.retry });
    },
    [items, run],
  );

  const cancel = useCallback((id: number) => cancelWaiting((i) => i.id === id), [cancelWaiting]);
  const stop = useCallback(() => controller.current?.abort(), []);

  const newChat = useCallback(() => {
    generation.current += 1;
    controller.current?.abort();
    controller.current = null;
    history.current = [];
    setItems([]);
    setRunning(false);
    setDraft("");
  }, []);

  return useMemo(
    () => ({ items, running, open, draft, setOpen, setDraft, send, confirm, cancel, retry, stop, newChat }),
    [items, running, open, draft, send, confirm, cancel, retry, stop, newChat],
  );
}

export const CopilotContext = createContext<Copilot | null>(null);

export function useCopilot(): Copilot {
  const copilot = useContext(CopilotContext);
  if (!copilot) throw new Error("useCopilot needs the CopilotContext from the Shell");
  return copilot;
}
