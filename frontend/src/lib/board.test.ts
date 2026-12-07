import { describe, expect, it } from "vitest";
import { applyMove } from "./board";
import { boardOf, deal } from "../test/utils";

const board = () =>
  boardOf([
    deal(1, "a", "Proposal", 1000), // 40% -> 400
    deal(2, "b", "Proposal", 2000), // 800
    deal(3, "c", "New", 500), // 5% -> 25
    deal(4, "d", "Won", 9000),
    deal(5, "e", "Lost", 7000),
  ]);

const column = (b: ReturnType<typeof board>, stage: string) => b.stages.find((c) => c.stage === stage)!;

describe("R-PIPE-4 board totals", () => {
  it("count open deals only, so Won and Lost are left out", () => {
    const b = board();
    expect(b.totals).toEqual({ count: 3, value_cents: 350_000, expected_revenue_cents: 122_500 });
  });

  it("recalculate at once when a card moves to another column", () => {
    const moved = applyMove(board(), 2, "Negotiation", null); // 2000 now at 70% -> 1400
    expect(column(moved, "Proposal").count).toBe(1);
    expect(column(moved, "Proposal").value_cents).toBe(100_000);
    expect(column(moved, "Negotiation").value_cents).toBe(200_000);
    expect(column(moved, "Negotiation").expected_revenue_cents).toBe(140_000);
    expect(moved.totals.expected_revenue_cents).toBe(40_000 + 140_000 + 2_500);
    expect(moved.totals.count).toBe(3);
  });

  it("drop the card out of the open totals when it moves to Won or Lost", () => {
    const won = applyMove(board(), 2, "Won", null);
    expect(won.totals).toEqual({ count: 2, value_cents: 150_000, expected_revenue_cents: 42_500 });
    expect(column(won, "Won").value_cents).toBe(1_100_000);
    expect(column(won, "Won").expected_revenue_cents).toBe(900_000 + 200_000);
    const lost = applyMove(board(), 1, "Lost", null);
    expect(lost.totals.count).toBe(2);
    expect(column(lost, "Lost").expected_revenue_cents).toBe(0);
  });

  it("bring a card back into the open totals when it leaves Won", () => {
    const back = applyMove(board(), 4, "Qualified", null); // 9000 at 20% -> 1800
    expect(back.totals.count).toBe(4);
    expect(back.totals.value_cents).toBe(350_000 + 900_000);
    expect(back.totals.expected_revenue_cents).toBe(122_500 + 180_000);
  });
});

describe("R-PIPE-2 where a dropped card lands", () => {
  const ids = (b: ReturnType<typeof board>, stage: string) => column(b, stage).deals.map((d) => d.id);

  it("goes above the card it was dropped on, at the top, or at the bottom", () => {
    expect(ids(applyMove(board(), 3, "Proposal", 1), "Proposal")).toEqual([3, 1, 2]);
    expect(ids(applyMove(board(), 3, "Proposal", 2), "Proposal")).toEqual([1, 3, 2]);
    expect(ids(applyMove(board(), 3, "Proposal", null), "Proposal")).toEqual([1, 2, 3]);
  });

  it("can be reordered inside its own column without changing the probability", () => {
    const b = board();
    b.stages.find((c) => c.stage === "Proposal")!.deals[0].probability = 55;
    const moved = applyMove(b, 1, "Proposal", null);
    expect(ids(moved, "Proposal")).toEqual([2, 1]);
    expect(column(moved, "Proposal").deals[1].probability).toBe(55);
  });

  it("takes the new stage's probability when it changes column", () => {
    expect(column(applyMove(board(), 3, "Negotiation", null), "Negotiation").deals[0].probability).toBe(70);
  });

  it("ignores an unknown card", () => {
    const b = board();
    expect(applyMove(b, 99, "Won", null)).toBe(b);
  });
});
