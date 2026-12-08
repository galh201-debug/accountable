import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMoveDeal, usePipeline } from "../../api/hooks";
import type { Column, Deal } from "../../api/types";
import { AddDealButton } from "../../components/AddDealButton";
import { Icon } from "../../components/Icon";
import { PageTop } from "../../components/Shell";
import { ErrorState, Loading } from "../../components/States";
import { LateTag } from "../../components/Tags";
import { useToast } from "../../components/Toast";
import { formatDate, formatMoney, formatMoneyShort } from "../../lib/format";
import { dropTarget, isSamePlace, stageAtX, type Box } from "../../lib/drop";
import { STAGE_COLORS, type Stage } from "../../lib/stages";
import { DealFormPanel } from "../records/forms";

/** "$30,000 USD" with the currency set small, as in the mockup. */
function StripMoney({ cents }: { cents: number }) {
  return (
    <>
      {formatMoney(cents).replace(" USD", "")}
      <small> USD</small>
    </>
  );
}

const columnId = (stage: Stage) => `column:${stage}`;

function CardBody({ deal }: { deal: Deal }) {
  const color = STAGE_COLORS[deal.stage];
  return (
    <>
      <div className="r1">
        <div className="n">{deal.name}</div>
        <span className="grip">
          <Icon name="grip" />
        </span>
      </div>
      <div className="o">{deal.organization_name ?? "No organization"}</div>
      <div className="r3">
        <span className="v">{formatMoney(deal.value_cents)}</span>
        <span className="e">{deal.probability}%</span>
      </div>
      <div className="bar">
        <i style={{ width: `${deal.probability}%`, background: color.bar }} />
      </div>
      <div className="r4">
        <span className={deal.late ? "late" : undefined}>{formatDate(deal.close_date)}</span>
        {deal.late && <LateTag />}
      </div>
    </>
  );
}

function Card({ deal, justDragged }: { deal: Deal; justDragged: React.RefObject<boolean> }) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  // Dragging must not open the deal (R-PIPE-6).
  const openDeal = () => {
    if (!justDragged.current) navigate(`/deals/${deal.id}`);
  };
  // Space belongs to dragging (R-PIPE-7), so Enter is the keyboard's click.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && event.target === event.currentTarget) openDeal();
    else listeners?.onKeyDown?.(event);
  };
  return (
    <div
      ref={setNodeRef}
      className={`card${isDragging ? " dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`card-${deal.id}`}
      data-deal-id={deal.id}
      data-stage={deal.stage}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={`${deal.name}, ${deal.stage}. Press space to pick up, arrow keys to move, Enter to open.`}
      onClick={openDeal}
      onKeyDown={onKeyDown}
    >
      <CardBody deal={deal} />
      <Link
        to={`/deals/${deal.id}`}
        className="sr-only"
        onClick={(e) => {
          e.stopPropagation();
          if (justDragged.current) e.preventDefault();
        }}
      >
        Open {deal.name}
      </Link>
    </div>
  );
}

function ColumnView({
  column,
  maxValue,
  isOver,
  justDragged,
  onAdd,
}: {
  column: Column;
  maxValue: number;
  isOver: boolean;
  justDragged: React.RefObject<boolean>;
  onAdd: () => void;
}) {
  const color = STAGE_COLORS[column.stage];
  const { setNodeRef } = useDroppable({ id: columnId(column.stage) });
  const share = Math.max((column.value_cents / (maxValue || 1)) * 100, 6);
  return (
    <section
      ref={setNodeRef}
      className={`col${isOver ? " over" : ""}`}
      aria-label={`${column.stage} column`}
      data-stage={column.stage}
    >
      <div className="chip" style={{ background: color.bg, color: color.ink }}>
        <div className="row">
          <span>{column.stage}</span>
          <span className="ct" aria-label={`${column.count} deals`}>
            {column.count}
          </span>
        </div>
        <div className="f">
          <div>
            <span>Value </span>
            <span style={{ fontFamily: "var(--mono)", opacity: 1 }} data-testid={`value-${column.stage}`}>
              {formatMoney(column.value_cents)}
            </span>
          </div>
          <div>
            <span>Expected </span>
            <span style={{ fontFamily: "var(--mono)", opacity: 1 }} data-testid={`expected-${column.stage}`}>
              {formatMoney(column.expected_revenue_cents)}
            </span>
          </div>
        </div>
        <div className="bar" style={{ background: "rgba(255,255,255,.35)" }}>
          <i style={{ width: `${share}%`, background: "rgba(7,59,76,.72)" }} />
        </div>
      </div>
      <SortableContext items={column.deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        {column.deals.map((deal) => (
          <Card key={deal.id} deal={deal} justDragged={justDragged} />
        ))}
      </SortableContext>
      <button type="button" className="add" onClick={onAdd}>
        <Icon name="plus" />
        Add deal<span className="sr-only"> to {column.stage}</span>
      </button>
    </section>
  );
}

export function PipelinePage() {
  const query = usePipeline();
  const toast = useToast();
  const move = useMoveDeal(toast);
  const [active, setActive] = useState<Deal | null>(null);
  const [overStage, setOverStage] = useState<Stage | null>(null);
  const [adding, setAdding] = useState<Stage | null>(null);
  const justDragged = useRef(false);
  const positions = useRef<{ cards: Map<number, Box>; columns: Map<Stage, Box> } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  if (query.isLoading) return <Loading label="Loading the pipeline" />;
  if (query.isError || !query.data) return <ErrorState error={query.error} retry={query.refetch} />;
  const board = query.data;
  const maxValue = Math.max(...board.stages.map((c) => c.value_cents));

  // Where every card and column was when the drag began, before anything shuffled aside.
  const snapshot = () => {
    const cards = new Map<number, Box>();
    document.querySelectorAll<HTMLElement>("[data-deal-id]").forEach((el) => {
      const r = el.getBoundingClientRect();
      cards.set(Number(el.dataset.dealId), { top: r.top, left: r.left, width: r.width, height: r.height });
    });
    const columns = new Map<Stage, Box>();
    document.querySelectorAll<HTMLElement>("section[data-stage]").forEach((el) => {
      const r = el.getBoundingClientRect();
      columns.set(el.dataset.stage as Stage, { top: r.top, left: r.left, width: r.width, height: r.height });
    });
    return { cards, columns };
  };

  const onDragStart = (event: DragStartEvent) => {
    justDragged.current = true;
    positions.current = snapshot();
    setActive(board.stages.flatMap((c) => c.deals).find((d) => d.id === event.active.id) ?? null);
  };

  const droppedBox = (event: { active: { rect: { current: { translated: Box | null } } } }) =>
    event.active.rect.current.translated;

  const onDragMove = (event: DragMoveEvent) => {
    const box = droppedBox(event);
    if (box && positions.current) setOverStage(stageAtX(box.left + box.width / 2, positions.current.columns));
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActive(null);
    setOverStage(null);
    // Keep the "just dragged" flag up briefly so the click that follows a drop is ignored.
    setTimeout(() => (justDragged.current = false), 150);
    const box = droppedBox(event);
    if (!box || !positions.current || !event.over) return;
    const dealId = Number(event.active.id);
    const target = dropTarget(board, dealId, box, positions.current.cards, positions.current.columns);
    if (isSamePlace(board, dealId, target)) return;
    move.mutate({ id: dealId, stage: target.stage, beforeId: target.beforeId });
  };

  return (
    <>
      <PageTop title="Pipeline">
        <AddDealButton />
      </PageTop>
      <div className="strip">
        <div>
          <div className="lbl">Open deals, total value</div>
          <div className="num" data-testid="board-value">
            <StripMoney cents={board.totals.value_cents} />
          </div>
        </div>
        <div>
          <div className="lbl">Expected revenue</div>
          <div className="num" style={{ color: "var(--sea-green)" }} data-testid="board-expected">
            <StripMoney cents={board.totals.expected_revenue_cents} />
          </div>
        </div>
        <div>
          <div className="lbl">Open deals</div>
          <div className="num" data-testid="board-count">
            {board.totals.count}
          </div>
        </div>
        <div className="stage-band" role="img" aria-label="Open pipeline value split by stage">
          {board.stages
            .filter((c) => c.stage !== "Won" && c.stage !== "Lost" && c.value_cents > 0)
            .map((c) => (
              <div
                key={c.stage}
                style={{
                  flexGrow: c.value_cents,
                  background: STAGE_COLORS[c.stage].bg,
                  color: STAGE_COLORS[c.stage].ink,
                }}
                title={`${c.stage}: ${formatMoney(c.value_cents)}`}
              >
                <b>{c.stage}</b>
                <span>{formatMoneyShort(c.value_cents)}</span>
              </div>
            ))}
        </div>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActive(null);
          setOverStage(null);
          setTimeout(() => (justDragged.current = false), 150);
        }}
      >
        <div className="board">
          {board.stages.map((column) => (
            <ColumnView
              key={column.stage}
              column={column}
              maxValue={maxValue}
              isOver={overStage === column.stage && active !== null}
              justDragged={justDragged}
              onAdd={() => setAdding(column.stage)}
            />
          ))}
        </div>
        <DragOverlay>
          {active ? (
            <div className="card overlay">
              <CardBody deal={active} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {adding && <DealFormPanel defaultStage={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
