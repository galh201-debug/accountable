import type { CardField } from "../../api/types";
import { Icon } from "../../components/Icon";
import { formatAnswer } from "./formatAnswer";
import { CANCELLED, type Item } from "./useCopilot";

type Of<K extends Item["kind"]> = Extract<Item, { kind: K }>;

export interface MessageActions {
  confirm: (id: number) => void;
  cancel: (id: number) => void;
  retry: (id: number) => void;
  busy: boolean;
}

function Step({ item }: { item: Of<"step"> }) {
  const icon = { running: "spinner", done: "check", failed: "alert" }[item.state];
  return (
    <div className={`copilot-step is-${item.state}`}>
      <Icon name={icon} className={item.state === "running" ? "spin" : ""} />
      <span>
        {item.words}
        {item.state === "failed" && <span className="copilot-step-reason">: {item.reason}</span>}
      </span>
      {item.state === "done" && <span className="sr-only"> (done)</span>}
    </div>
  );
}

function Field({ field }: { field: CardField }) {
  const value = (text: string) => <b className={field.mono ? "mono" : undefined}>{text}</b>;
  return (
    <li>
      <span className="copilot-field-label">{field.label}:</span>{" "}
      {field.from === null ? (
        value(field.to)
      ) : (
        <>
          from {value(field.from)} to {value(field.to)}
        </>
      )}
    </li>
  );
}

// Money ("$12,400 USD"), dates ("12 Mar 2026") and percentages ("40%") in an effect line.
const FIGURE = /(\$[\d,]+(?:\.\d+)? [A-Z]{3}|\d{1,2} [A-Z][a-z]{2} \d{4}|\d+(?:\.\d+)?%)/;

/** Spec 2.4: figures in a change card are set in the mono font. */
function withFigures(text: string) {
  return text.split(FIGURE).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="mono">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

const OUTCOME: Record<string, string> = { cancelled: CANCELLED };

function Card({ item, actions }: { item: Of<"card">; actions: MessageActions }) {
  const { card, state } = item;
  const answered = state !== "waiting" && state !== "confirming";
  return (
    <section className={`copilot-card is-${state}`} aria-label={card.title}>
      <h3>{card.title}</h3>
      <ul className="copilot-fields">
        {card.fields.map((field) => (
          <Field key={field.label} field={field} />
        ))}
      </ul>
      {card.effects.length > 0 && (
        <ul className="copilot-effects" aria-label="Also">
          {card.effects.map((effect) => (
            <li key={effect}>{withFigures(effect)}</li>
          ))}
        </ul>
      )}
      {answered ? (
        <p className={`copilot-outcome is-${state}`} role="status">
          {state === "done" && <Icon name="check" />}
          {item.message ?? OUTCOME[state]}
        </p>
      ) : (
        <div className="copilot-card-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={state === "confirming" || actions.busy}
            onClick={() => actions.confirm(item.id)}
          >
            {state === "confirming" ? "Confirming…" : "Confirm"}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={state === "confirming"}
            onClick={() => actions.cancel(item.id)}
          >
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}

function Problem({ item, actions }: { item: Of<"problem">; actions: MessageActions }) {
  return (
    <div className="copilot-problem" role="alert">
      <Icon name="alert" />
      <p>{item.message}</p>
      {item.retry !== null && (
        <button type="button" className="btn btn-quiet" disabled={actions.busy} onClick={() => actions.retry(item.id)}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Message({ item, actions }: { item: Item; actions: MessageActions }) {
  switch (item.kind) {
    case "user":
      return <div className="copilot-msg is-user">{item.text}</div>;
    case "answer":
      return <div className="copilot-msg is-answer">{formatAnswer(item.text)}</div>;
    case "step":
      return <Step item={item} />;
    case "card":
      return <Card item={item} actions={actions} />;
    case "problem":
      return <Problem item={item} actions={actions} />;
    case "note":
      return <p className="copilot-note">{item.text}</p>;
  }
}
