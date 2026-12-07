import { describe, expect, it } from "vitest";
import { boardOf, deal } from "../test/utils";
import { dropTarget, isSamePlace, stageAtX, type Box } from "./drop";
import type { Stage } from "./stages";

// Two columns side by side: Qualified at x 0 to 200 holds cards 1, 2, 3 (each 100 high, 110 apart);
// Proposal at x 220 to 420 holds card 4.
const board = boardOf([
  deal(1, "a", "Qualified", 1),
  deal(2, "b", "Qualified", 1),
  deal(3, "c", "Qualified", 1),
  deal(4, "d", "Proposal", 1),
]);
const card = (left: number, top: number): Box => ({ left, top, width: 200, height: 100 });
const cards = new Map<number, Box>([
  [1, card(0, 100)],
  [2, card(0, 210)],
  [3, card(0, 320)],
  [4, card(220, 100)],
]);
const columns = new Map<Stage, Box>([
  ["New", { left: -240, top: 0, width: 200, height: 600 }],
  ["Qualified", { left: 0, top: 0, width: 200, height: 600 }],
  ["Proposal", { left: 220, top: 0, width: 200, height: 600 }],
  ["Negotiation", { left: 440, top: 0, width: 200, height: 600 }],
  ["Won", { left: 660, top: 0, width: 200, height: 600 }],
  ["Lost", { left: 880, top: 0, width: 200, height: 600 }],
]);
// A dropped card whose middle is at (x, y)
const at = (x: number, y: number): Box => ({ left: x - 100, top: y - 50, width: 200, height: 100 });

describe("R-PIPE-2 where a dropped card lands", () => {
  it("finds the column under the card's middle, or the nearest one", () => {
    expect(stageAtX(100, columns)).toBe("Qualified");
    expect(stageAtX(300, columns)).toBe("Proposal");
    expect(stageAtX(210, columns)).toBe("Qualified"); // in the gap, nearer to Qualified
    expect(stageAtX(5000, columns)).toBe("Lost");
  });

  it("goes above the card whose middle is below the dropped card's middle", () => {
    expect(dropTarget(board, 3, at(100, 240), cards, columns)).toEqual({ stage: "Qualified", beforeId: 2 }); // just above b's middle (260)
    expect(dropTarget(board, 3, at(100, 90), cards, columns)).toEqual({ stage: "Qualified", beforeId: 1 }); // top
  });

  it("goes to the bottom when it is below every card", () => {
    expect(dropTarget(board, 1, at(100, 500), cards, columns)).toEqual({ stage: "Qualified", beforeId: null });
  });

  it("moving down inside its own column lands after the card whose middle it passes", () => {
    // a (middle 150) dragged to just past b's middle (260): after b, so above c
    expect(dropTarget(board, 1, at(100, 275), cards, columns)).toEqual({ stage: "Qualified", beforeId: 3 });
    // and just above b's middle: still above b, which is where a already is relative to b? no: above b means same place
    const same = dropTarget(board, 1, at(100, 240), cards, columns);
    expect(same).toEqual({ stage: "Qualified", beforeId: 2 });
    expect(isSamePlace(board, 1, same)).toBe(true);
  });

  it("lands between the cards of another column, and in an empty one", () => {
    expect(dropTarget(board, 1, at(320, 90), cards, columns)).toEqual({ stage: "Proposal", beforeId: 4 });
    expect(dropTarget(board, 1, at(320, 400), cards, columns)).toEqual({ stage: "Proposal", beforeId: null });
    expect(dropTarget(board, 1, at(540, 300), cards, columns)).toEqual({ stage: "Negotiation", beforeId: null });
  });

  it("a keyboard snap onto a card's own position puts it above that card, or below when moving down", () => {
    expect(dropTarget(board, 4, at(100, 260), cards, columns)).toEqual({ stage: "Qualified", beforeId: 2 });
    expect(dropTarget(board, 1, at(100, 260), cards, columns)).toEqual({ stage: "Qualified", beforeId: 3 });
  });

  it("recognises a drop that changes nothing", () => {
    expect(isSamePlace(board, 2, { stage: "Qualified", beforeId: 3 })).toBe(true);
    expect(isSamePlace(board, 3, { stage: "Qualified", beforeId: null })).toBe(true);
    expect(isSamePlace(board, 2, { stage: "Qualified", beforeId: 1 })).toBe(false);
    expect(isSamePlace(board, 2, { stage: "Proposal", beforeId: null })).toBe(false);
  });
});
