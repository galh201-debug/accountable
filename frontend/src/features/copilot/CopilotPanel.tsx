import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { api } from "../../api/client";
import type { CopilotStatus } from "../../api/types";
import { Icon } from "../../components/Icon";
import { Message } from "./Message";
import { useCopilot } from "./useCopilot";
import "./copilot.css";

export const MAX_MESSAGE = 2000;
export const NO_KEY =
  "The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then start Accountable again.";
export const EXAMPLES = [
  "Which deals close this month?",
  "Move the Acme deal to Won",
  "Add a note to the Acme deal: sent the contract",
];

export const privacyNote = (model: string) =>
  `Questions, the records the Copilot reads to answer them, and your name, go to ${model} through OpenRouter. ` +
  "It can get things wrong, so check anything important on its page.";

export function useCopilotStatus() {
  return useQuery({ queryKey: ["copilot-status"], queryFn: () => api<CopilotStatus>("GET", "/copilot") });
}

function Welcome({ model, pick }: { model: string; pick: (text: string) => void }) {
  return (
    <div className="copilot-welcome">
      <p className="copilot-privacy">{privacyNote(model)}</p>
      <p className="copilot-try">Try asking</p>
      <ul className="copilot-examples">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <button type="button" onClick={() => pick(example)}>
              {example}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** R-COP-1, R-COP-2: the conversation, a text box and Send, on the right of every page. */
export function CopilotPanel({ onClose }: { onClose: () => void }) {
  const copilot = useCopilot();
  const status = useCopilotStatus();
  const panel = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  // Off only once the server says there is no key: a message typed while that loads still goes.
  const blocked = status.data?.ready === false;
  const canSend = !blocked && copilot.draft.trim().length > 0;

  useEffect(() => box.current?.focus(), []); // R-COP-22

  // Escape closes the panel when the key is pressed inside it, so a dialog's Escape stays the dialog's.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && panel.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    log.current?.scrollTo?.({ top: log.current.scrollHeight });
  }, [copilot.items]);

  const send = () => {
    if (canSend && !copilot.running) copilot.send(copilot.draft);
  };

  const onBoxKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  const pick = (example: string) => {
    copilot.setDraft(example);
    box.current?.focus();
  };

  const actions = { confirm: copilot.confirm, cancel: copilot.cancel, retry: copilot.retry, busy: copilot.running };

  return (
    <aside id="copilot-panel" ref={panel} className="copilot" aria-label="Copilot">
      <div className="copilot-box">
        <header className="copilot-head">
          <Icon name="copilot" />
          <h2>Copilot</h2>
          <div className="grow" />
          <button type="button" className="btn btn-quiet copilot-small" onClick={copilot.newChat}>
            New chat
          </button>
          <button type="button" className="copilot-close" aria-label="Close the Copilot" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="copilot-log" ref={log} role="log" aria-live="polite">
          {blocked && (
            <p className="copilot-problem copilot-no-key" role="alert">
              <Icon name="alert" />
              {NO_KEY}
            </p>
          )}
          {!blocked && copilot.items.length === 0 && status.data && <Welcome model={status.data.model} pick={pick} />}
          {copilot.items.map((item) => (
            <Message key={item.id} item={item} actions={actions} />
          ))}
        </div>

        <form
          className="copilot-form"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <textarea
            ref={box}
            aria-label="Message the Copilot"
            placeholder={blocked ? "The Copilot is off" : "Ask about your records, or ask for a change"}
            rows={2}
            maxLength={MAX_MESSAGE}
            disabled={blocked}
            value={copilot.draft}
            onChange={(event) => copilot.setDraft(event.target.value)}
            onKeyDown={onBoxKey}
          />
          {copilot.running ? (
            <button type="button" className="btn btn-quiet copilot-stop" onClick={copilot.stop}>
              <Icon name="stop" />
              Stop
            </button>
          ) : (
            <button type="submit" className="btn btn-primary copilot-send" disabled={!canSend}>
              <Icon name="send" />
              Send
            </button>
          )}
        </form>
      </div>
    </aside>
  );
}
