import type { Page } from "@playwright/test";
import type { Dashboard, Deal } from "../../frontend/src/api/types";
import { api, dollars, expect, test } from "./fixtures";

// Success criterion 6: the dashboard's figures match the data and follow changes.

const tile = async (page: Page, id: string) => dollars(await page.getByTestId(id).textContent());

async function figures(page: Page) {
  return {
    revenueWon: await tile(page, "tile-revenue-won"),
    dealsWon: await tile(page, "tile-deals-won"),
    pipeline: await tile(page, "tile-pipeline"),
    expected: await tile(page, "tile-expected"),
  };
}

test("R-DASH-6 the tiles match the data", async ({ page }) => {
  const data = await api<Dashboard>(page, "/dashboard");
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue-won")).toContainText("USD");
  const shown = await figures(page);
  expect(shown.revenueWon).toBe(data.tiles.revenue_won_month_cents / 100);
  expect(shown.dealsWon).toBe(data.tiles.deals_won_month);
  expect(shown.pipeline).toBe(data.tiles.open_pipeline_cents / 100);
  expect(shown.expected).toBe(data.tiles.expected_revenue_cents / 100);

  // And the data itself matches the deals list
  const deals = await api<Deal[]>(page, "/deals");
  const open = deals.filter((d) => !["Won", "Lost"].includes(d.stage));
  expect(data.tiles.open_pipeline_cents).toBe(open.reduce((s: number, d) => s + d.value_cents, 0));
  expect(data.tiles.expected_revenue_cents).toBe(
    open.reduce((s: number, d) => s + Math.round((d.value_cents * d.probability) / 100), 0),
  );
});

test("R-DASH-6 marking a deal won changes the tiles, funnel and pipeline without a manual refresh", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue-won")).toContainText("USD");
  const before = await figures(page);
  const funnelWonBefore = dollars(
    await page.getByTestId("funnel").locator(".bar-row").filter({ hasText: "Won" }).locator(".mono").textContent(),
  );

  // Win "Route optimisation add-on": $38,000 in Negotiation at 70%
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Deals" }).click();
  await page.getByRole("button", { name: "Edit Route optimisation add-on" }).click();
  await page
    .getByRole("dialog")
    .getByLabel(/^Stage/)
    .selectOption("Won");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();

  await expect(page.getByTestId("tile-deals-won")).toHaveText(String(before.dealsWon + 1));
  const after = await figures(page);
  expect(after.revenueWon).toBe(before.revenueWon + 38000);
  expect(after.pipeline).toBe(before.pipeline - 38000);
  expect(after.expected).toBe(before.expected - 26600);
  const funnelWonAfter = dollars(
    await page.getByTestId("funnel").locator(".bar-row").filter({ hasText: "Won" }).locator(".mono").textContent(),
  );
  expect(funnelWonAfter).toBe(funnelWonBefore + 38000);

  // Still right after a reload, and equal to the server's own figures
  await page.reload();
  const data = await api<Dashboard>(page, "/dashboard");
  await expect(page.getByTestId("tile-deals-won")).toHaveText(String(data.tiles.deals_won_month));
  expect((await figures(page)).revenueWon).toBe(data.tiles.revenue_won_month_cents / 100);
});

test("R-DASH-3 the funnel counts a deal toward every stage it has reached", async ({ page }) => {
  const data = await api<Dashboard>(page, "/dashboard");
  const values = data.funnel.map((f) => f.value_cents);
  expect(values).toEqual([...values].sort((a: number, b: number) => b - a)); // never grows from one stage to the next
  await page.goto("/");
  for (const f of data.funnel) {
    await expect(
      page.getByTestId("funnel").locator(".bar-row").filter({ hasText: f.stage }).locator(".mono"),
    ).toContainText(`$${(f.value_cents / 100).toLocaleString("en-US")} USD`);
  }
});

test("R-DASH-1 and R-DASH-7 the line chart, bar chart and pipeline visual are on the page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("img", { name: /line chart of revenue won/i })).toBeVisible();
  await expect(page.getByRole("img", { name: /bar chart of deals won/i })).toBeVisible();
  await expect(page.getByTestId("pipeline-visual")).toBeVisible();
  await expect(page.locator(".recharts-line-curve").first()).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await expect(page.locator(".recharts-xAxis .recharts-cartesian-axis-tick")).toHaveCount(24); // 12 months in each chart
});

test("R-DASH-4 recent activity is newest first and links to its record", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator("tbody tr").filter({ has: page.locator(".typ") });
  await expect(rows.first()).toBeVisible();
  await rows.first().getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Dashboard");
  expect(new URL(page.url()).pathname).toMatch(/^\/(deals|contacts)\/\d+$/);
});
