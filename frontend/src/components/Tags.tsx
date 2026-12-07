import { STAGE_COLORS, type Stage } from "../lib/stages";

export function StageTag({ stage }: { stage: Stage }) {
  const c = STAGE_COLORS[stage];
  return (
    <span className="stage-tag" style={{ background: c.bg, color: c.ink }}>
      {stage}
    </span>
  );
}

export function StatusTag({ status }: { status: string }) {
  return <span className={`status-tag status-${status}`}>{status}</span>;
}

export function LateTag() {
  return <span className="tag tag-late">Late</span>;
}
