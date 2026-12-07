import type { Board } from "../api/types";
import { STAGES, type Stage } from "./stages";

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const centerX = (b: Box) => b.left + b.width / 2;
const centerY = (b: Box) => b.top + b.height / 2;

/** The column whose horizontal span holds `x`, or the nearest one. */
export function stageAtX(x: number, columns: Map<Stage, Box>): Stage {
  let best: Stage = STAGES[0];
  let bestDistance = Infinity;
  for (const stage of STAGES) {
    const box = columns.get(stage);
    if (!box) continue;
    const distance = x < box.left ? box.left - x : x > box.left + box.width ? x - (box.left + box.width) : 0;
    if (distance < bestDistance) {
      best = stage;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Where a dropped card goes: the column under its centre, and the card it lands just above
 * (null means the bottom). Positions are those recorded before the drag began, so the cards
 * that shuffled aside during the drag don't matter.
 *
 * Moving down inside its own column puts the card after the card whose middle it reaches. In every
 * other case it goes above the first card whose middle is at or below the dropped card's middle.
 */
export function dropTarget(
  board: Board,
  dealId: number,
  dropped: Box,
  cards: Map<number, Box>,
  columns: Map<Stage, Box>,
): { stage: Stage; beforeId: number | null } {
  const stage = stageAtX(centerX(dropped), columns);
  const column = board.stages.find((c) => c.stage === stage)!;
  const home = board.stages.find((c) => c.deals.some((d) => d.id === dealId))!;
  const startBox = cards.get(dealId);
  const movingDown = home.stage === stage && startBox !== undefined && centerY(dropped) > centerY(startBox) + 1;
  const y = centerY(dropped);
  const slack = movingDown ? 0 : 2;

  for (const deal of column.deals) {
    if (deal.id === dealId) continue;
    const box = cards.get(deal.id);
    if (box && centerY(box) + slack > y && (movingDown ? centerY(box) > y : true)) {
      return { stage, beforeId: deal.id };
    }
  }
  return { stage, beforeId: null };
}

/** True if dropping there leaves the card exactly where it was. */
export function isSamePlace(board: Board, dealId: number, target: { stage: Stage; beforeId: number | null }): boolean {
  const home = board.stages.find((c) => c.deals.some((d) => d.id === dealId))!;
  if (home.stage !== target.stage) return false;
  const index = home.deals.findIndex((d) => d.id === dealId);
  return (home.deals[index + 1]?.id ?? null) === target.beforeId;
}
