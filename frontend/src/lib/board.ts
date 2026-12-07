import type { Board, Column, Deal } from "../api/types";
import { isOpenStage, STAGE_PROBABILITY, type Stage } from "./stages";

function expected(deal: Deal): number {
  return Math.round((deal.value_cents * deal.probability) / 100);
}

/** Recompute one column's count, value and expected revenue from its cards. */
export function columnWithTotals(stage: Stage, deals: Deal[]): Column {
  return {
    stage,
    deals,
    count: deals.length,
    value_cents: deals.reduce((sum, d) => sum + d.value_cents, 0),
    expected_revenue_cents: deals.reduce((sum, d) => sum + d.expected_revenue_cents, 0),
  };
}

/** Board totals count open deals only: Won and Lost are left out. */
export function boardTotals(columns: Column[]): Board["totals"] {
  const open = columns.filter((c) => isOpenStage(c.stage));
  return {
    count: open.reduce((s, c) => s + c.count, 0),
    value_cents: open.reduce((s, c) => s + c.value_cents, 0),
    expected_revenue_cents: open.reduce((s, c) => s + c.expected_revenue_cents, 0),
  };
}

/**
 * The board as it will look after a drop, worked out in the browser so the figures change at once.
 * A card that changes column takes the new stage's usual probability, as the server will do.
 */
export function applyMove(board: Board, dealId: number, stage: Stage, beforeId: number | null): Board {
  const moving = board.stages.flatMap((c) => c.deals).find((d) => d.id === dealId);
  if (!moving) return board;
  const changedStage = moving.stage !== stage;
  const probability = changedStage ? STAGE_PROBABILITY[stage] : moving.probability;
  const moved: Deal = { ...moving, stage, probability };
  moved.expected_revenue_cents = expected(moved);
  moved.late = isOpenStage(stage) ? moving.late : false;

  const columns = board.stages.map((column) => {
    const rest = column.deals.filter((d) => d.id !== dealId);
    if (column.stage !== stage) return columnWithTotals(column.stage, rest);
    const index = beforeId === null ? rest.length : rest.findIndex((d) => d.id === beforeId);
    const at = index === -1 ? rest.length : index;
    return columnWithTotals(column.stage, [...rest.slice(0, at), moved, ...rest.slice(at)]);
  });
  return { stages: columns, totals: boardTotals(columns) };
}
