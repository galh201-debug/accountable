import { Link } from "react-router-dom";
import { useFollowUpDone } from "../api/hooks";
import type { Activity } from "../api/types";
import { followUpText, formatDateTime, isOverdue, toIsoDate } from "../lib/format";
import { EmptyState } from "./States";
import { Icon } from "./Icon";
import { useToast } from "./Toast";

export const today = () => toIsoDate(new Date());

export function ActivityIcon({ activity }: { activity: Pick<Activity, "kind" | "type"> }) {
  const name = activity.kind === "stage_change" ? "move" : activity.type;
  return (
    <span className={`ico ${name}`}>
      <Icon name={name} />
    </span>
  );
}

/** Newest first. Stage-change entries are automatic, so they have no edit or delete. */
export function Timeline({
  items,
  onEdit,
  onDelete,
  showLinks,
}: {
  items: Activity[];
  onEdit: (a: Activity) => void;
  onDelete: (a: Activity) => void;
  showLinks?: "deal" | "contact";
}) {
  const done = useFollowUpDone(useToast());
  if (items.length === 0) {
    return (
      <EmptyState title="Nothing here yet">
        <p>Log a note, call or email to start the timeline.</p>
      </EmptyState>
    );
  }
  return (
    <div className="timeline">
      {items.map((a) => (
        <div className="tl" key={a.id}>
          <ActivityIcon activity={a} />
          <div>
            <div className="what">
              {a.kind === "stage_change" ? (
                a.description
              ) : (
                <span style={{ textTransform: "capitalize" }}>{a.type}</span>
              )}
            </div>
            {a.kind === "manual" && (
              <div className={a.description ? "" : "mut"}>{a.description || "No description"}</div>
            )}
            <div className="when">Added by {a.created_by_name}</div>
            {showLinks === "deal" && a.deal_id && (
              <Link className="link when" to={`/deals/${a.deal_id}`}>
                {a.deal_name}
              </Link>
            )}
            {showLinks === "contact" && a.contact_id && (
              <Link className="link when" to={`/contacts/${a.contact_id}`}>
                {a.contact_name}
              </Link>
            )}
            {a.follow_up_date && (
              <div className={`follow${a.done ? " done" : ""}`}>
                {a.done ? (
                  <>
                    <span>Follow-up done</span>
                    <button type="button" className="chk" onClick={() => done.mutate({ id: a.id, done: false })}>
                      <Icon name="undo" />
                      Undo
                    </button>
                  </>
                ) : (
                  <>
                    <span className={`due ${isOverdue(a.follow_up_date, today()) ? "late" : "soon"}`}>
                      {followUpText(a.follow_up_date, today())}
                    </span>
                    <button type="button" className="chk" onClick={() => done.mutate({ id: a.id, done: true })}>
                      <Icon name="check" />
                      Mark done
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="when">{formatDateTime(a.occurred_at)}</div>
            {a.kind === "manual" && (
              <div>
                <button type="button" className="icon-btn" aria-label={`Edit ${a.type}`} onClick={() => onEdit(a)}>
                  <Icon name="edit" />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Delete ${a.type}`}
                  onClick={() => onDelete(a)}
                >
                  <Icon name="trash" />
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
