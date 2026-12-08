import type { Locator, Page } from "@playwright/test";
import type { Board, Deal } from "../../frontend/src/api/types";
import { api, dollars, expect, test } from "./fixtures";

// Success criterion 4: the pipeline board.

const column = (page: Page, stage: string) => page.locator(`section[data-stage="${stage}"]`);
const card = (page: Page, name: string) => page.getByTestId(/^card-/).filter({ hasText: name });
const cardNames = async (page: Page, stage: string) =>
  (
    await column(page, stage)
      .getByTestId(/^card-/)
      .locator(".n")
      .allTextContents()
  ).map((t) => t.trim());
const apiOrder = async (page: Page, stage: string) => {
  const board = await api<Board>(page, "/pipeline");
  return board.stages.find((s) => s.stage === stage)!.deals.map((d) => d.name);
};

/** Press on a card, move past the drag threshold, then glide to a point and let go. */
async function dragTo(page: Page, source: Locator, x: number, y: number) {
  const box = (await source.boundingBox())!;
  const startX = box.x + box.width / 2;
  const startY = box.y + 24;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 12, startY + 12, { steps: 4 });
  await page.mouse.move(x, y, { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

/** Drop so that the dragged card sits on the top or bottom edge of `target`, or on a column's header. */
async function dropOn(page: Page, source: Locator, target: Locator, edge: "top" | "bottom" | "middle" = "middle") {
  const t = (await target.boundingBox())!;
  const s = (await source.boundingBox())!;
  // The card is judged by where its centre ends up, so aim the pointer to put that just above or
  // below the target's middle. The pointer holds the card 24px below its top edge.
  const centerBelowPointer = s.height / 2 - 24;
  const delta = edge === "top" ? -14 : edge === "bottom" ? 14 : 0;
  const y = edge === "middle" ? t.y + t.height / 2 : t.y + t.height / 2 + delta - centerBelowPointer;
  await dragTo(page, source, t.x + t.width / 2, y);
}

test("R-PIPE-1 one column per stage, with a card per deal", async ({ page }) => {
  await page.goto("/pipeline");
  await expect(page.locator("section[data-stage]")).toHaveCount(6);
  const stages = await page
    .locator("section[data-stage]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-stage")));
  expect(stages).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  const deals = await api<Deal[]>(page, "/deals");
  await expect(page.getByTestId(/^card-/)).toHaveCount(deals.length);
  const one = card(page, "Seasonal menu supply");
  await expect(one).toContainText("Harbor & Pine Foods");
  await expect(one).toContainText("$12,800 USD");
  await expect(one).toContainText("27 ");
});

test("R-PIPE-2 dragging a card to another column changes its stage and probability, and the deals list shows both", async ({
  page,
}) => {
  await page.goto("/pipeline");
  const source = card(page, "Equipment financing review");
  await expect(column(page, "Proposal")).toContainText("Equipment financing review");
  await dropOn(page, source, column(page, "Negotiation").locator(".chip"));
  await expect(column(page, "Negotiation")).toContainText("Equipment financing review");
  await expect(column(page, "Proposal")).not.toContainText("Equipment financing review");

  const saved = async () => (await api<Deal[]>(page, "/deals")).find((d) => d.name === "Equipment financing review");
  await expect.poll(saved).toMatchObject({ stage: "Negotiation", probability: 70 });

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Deals" }).click();
  const row = page.getByRole("row").filter({ hasText: "Equipment financing review" });
  await expect(row).toContainText("Negotiation");
  await expect(row).toContainText("70%");
});

test("R-PIPE-3 a stage change adds a timeline entry, visible on the deal and in recent activity", async ({ page }) => {
  await page.goto("/pipeline");
  await dropOn(page, card(page, "Equipment financing review"), column(page, "Won").locator(".chip"));
  await expect(column(page, "Won")).toContainText("Equipment financing review");
  await page.waitForTimeout(400); // a click right after a drop is ignored on purpose (R-PIPE-6)
  await card(page, "Equipment financing review").click();
  await expect(page.getByRole("heading", { name: "Equipment financing review", level: 1 })).toBeVisible();
  await expect(page.getByText("Moved from Proposal to Won")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Moved from Proposal to Won" })).toBeVisible();
});

test("R-PIPE-4 totals change as soon as the card moves, before the server replies", async ({ page }) => {
  // Hold the server's reply back, so anything that changes now changed in the browser alone.
  await page.route("**/api/deals/*/move", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto("/pipeline");
  const boardExpected = () => page.getByTestId("board-expected");
  await expect(boardExpected()).toContainText("USD");
  const before = dollars(await boardExpected().textContent());
  const proposalBefore = dollars(await page.getByTestId("expected-Proposal").textContent());
  const negotiationBefore = dollars(await page.getByTestId("expected-Negotiation").textContent());

  await dropOn(page, card(page, "Equipment financing review"), column(page, "Negotiation").locator(".chip"));
  // $28,000: 40% in Proposal, 70% in Negotiation
  await expect(page.getByTestId("expected-Negotiation")).toContainText(
    String(negotiationBefore + 19600).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
    { timeout: 1500 },
  );
  expect(dollars(await page.getByTestId("expected-Proposal").textContent())).toBe(proposalBefore - 11200);
  expect(dollars(await boardExpected().textContent())).toBe(before + 8400);

  // Leaving for Won takes the deal out of the open totals
  await page.waitForTimeout(2800);
  const countBefore = Number(await page.getByTestId("board-count").textContent());
  await dropOn(page, card(page, "Equipment financing review"), column(page, "Won").locator(".chip"));
  await expect(page.getByTestId("board-count")).toHaveText(String(countBefore - 1), { timeout: 1500 });
});

test("R-PIPE-2 a card dropped in the middle or in its own column stays there, also after a refresh", async ({
  page,
}) => {
  await page.goto("/pipeline");
  await expect
    .poll(() => cardNames(page, "Qualified"))
    .toEqual([
      "Plant maintenance contract",
      "Campus network upgrade",
      "Project management tooling",
      "Seasonal menu supply",
    ]);

  // Last card to just above the second one
  await dropOn(page, card(page, "Seasonal menu supply"), card(page, "Campus network upgrade"), "top");
  await expect
    .poll(() => cardNames(page, "Qualified"))
    .toEqual([
      "Plant maintenance contract",
      "Seasonal menu supply",
      "Campus network upgrade",
      "Project management tooling",
    ]);
  await expect.poll(() => apiOrder(page, "Qualified")).toEqual(await cardNames(page, "Qualified"));

  // First card to the bottom of its own column
  await dropOn(page, card(page, "Plant maintenance contract"), card(page, "Project management tooling"), "bottom");
  await expect
    .poll(() => cardNames(page, "Qualified"))
    .toEqual([
      "Seasonal menu supply",
      "Campus network upgrade",
      "Project management tooling",
      "Plant maintenance contract",
    ]);

  await page.reload();
  await expect(card(page, "Seasonal menu supply")).toBeVisible();
  expect(await cardNames(page, "Qualified")).toEqual([
    "Seasonal menu supply",
    "Campus network upgrade",
    "Project management tooling",
    "Plant maintenance contract",
  ]);
  expect(await apiOrder(page, "Qualified")).toEqual(await cardNames(page, "Qualified"));
  // Moving inside the column did not change the stage or add a stage-change entry
  const deal = (await api<Deal[]>(page, "/deals")).find((d) => d.name === "Plant maintenance contract");
  expect(deal!.stage).toBe("Qualified");
  expect(deal!.probability).toBe(20);
});

test("R-PIPE-2 a card dropped between cards of another column lands between them", async ({ page }) => {
  await page.goto("/pipeline");
  await expect
    .poll(() => cardNames(page, "Proposal"))
    .toEqual(["Equipment financing review", "Retail analytics dashboard", "Patient intake redesign"]);
  await dropOn(page, card(page, "Seasonal menu supply"), card(page, "Retail analytics dashboard"), "top");
  await expect
    .poll(() => cardNames(page, "Proposal"))
    .toEqual([
      "Equipment financing review",
      "Seasonal menu supply",
      "Retail analytics dashboard",
      "Patient intake redesign",
    ]);
  await page.reload();
  await expect(card(page, "Seasonal menu supply")).toBeVisible();
  expect(await cardNames(page, "Proposal")).toEqual([
    "Equipment financing review",
    "Seasonal menu supply",
    "Retail analytics dashboard",
    "Patient intake redesign",
  ]);
});

test("R-PIPE-5 a deal added in a column starts at that stage", async ({ page }) => {
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Add deal to Proposal" }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await expect(dialog.getByLabel(/^Stage/)).toHaveValue("Proposal");
  await dialog.getByLabel(/^Name/).fill("Pipeline-made deal");
  await dialog.getByLabel(/^Value/).fill("10000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(column(page, "Proposal")).toContainText("Pipeline-made deal");
  const deal = (await api<Deal[]>(page, "/deals")).find((d) => d.name === "Pipeline-made deal");
  expect(deal!.stage).toBe("Proposal");
  expect(deal!.probability).toBe(40);
});

test("R-TBL-6 late deals stand out on their cards", async ({ page }) => {
  const late = (await api<Deal[]>(page, "/deals")).filter((d) => d.late);
  await page.goto("/pipeline");
  await expect(page.getByTestId(/^card-/).filter({ hasText: "Late" })).toHaveCount(late.length);
  for (const d of late) await expect(card(page, d.name)).toContainText("Late");
  await expect(card(page, "Seasonal menu supply")).not.toContainText("Late");
});

test("R-PIPE-6 clicking a card opens the deal, dragging it does not", async ({ page }) => {
  await page.goto("/pipeline");
  await dropOn(page, card(page, "Seasonal menu supply"), column(page, "Proposal").locator(".chip"));
  await expect(column(page, "Proposal")).toContainText("Seasonal menu supply");
  await page.waitForTimeout(400);
  expect(new URL(page.url()).pathname).toBe("/pipeline"); // the drag did not open the deal

  await card(page, "Seasonal menu supply").click();
  await expect(page.getByRole("heading", { name: "Seasonal menu supply", level: 1 })).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/^\/deals\/\d+$/);
});

test("R-PIPE-7 a card can be moved with the keyboard alone", async ({ page }) => {
  await page.goto("/pipeline");
  const target = card(page, "Seasonal menu supply");
  await expect(column(page, "Qualified")).toContainText("Seasonal menu supply");
  await target.focus();
  await page.keyboard.press("Space"); // pick up
  // Arrow keys hop from card to card: the first lands on a neighbour in this column, the second in the next one
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
  await page.keyboard.press("Space"); // drop
  await expect(column(page, "Proposal")).toContainText("Seasonal menu supply", { timeout: 5000 });
  const saved = async () => (await api<Deal[]>(page, "/deals")).find((d) => d.name === "Seasonal menu supply");
  await expect.poll(saved).toMatchObject({ stage: "Proposal", probability: 40 });
});

test("R-PIPE-4 a move the server rejects puts the card back and shows an error", async ({ page, allowedConsole }) => {
  allowedConsole.push(/500/);
  await page.route("**/api/deals/*/move", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ detail: "The move failed on purpose.", fields: {} }),
    }),
  );
  await page.goto("/pipeline");
  const beforeExpected = await page.getByTestId("board-expected").textContent();
  await dropOn(page, card(page, "Equipment financing review"), column(page, "Negotiation").locator(".chip"));
  await expect(page.getByRole("alert")).toContainText("The move failed on purpose.");
  await expect(column(page, "Proposal")).toContainText("Equipment financing review");
  await expect(column(page, "Negotiation")).not.toContainText("Equipment financing review");
  await expect(page.getByTestId("board-expected")).toHaveText(beforeExpected!);
  expect((await api<Deal[]>(page, "/deals")).find((d) => d.name === "Equipment financing review")!.stage).toBe(
    "Proposal",
  );
});
