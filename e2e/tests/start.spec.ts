import { expect, test } from "./fixtures";

// Success criterion 1: start and land on the dashboard, with sample data on every screen.
test("R-RUN-1 the app opens on the dashboard with sample data on every screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await expect(page.getByTestId("tile-revenue-won")).toContainText("USD");
  await expect(page.getByTestId("pipeline-visual")).toBeVisible();
  await expect(page.getByTestId("funnel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  await expect(page.getByTestId("follow-up").first()).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main" });
  for (const [link, heading, minRows] of [
    ["Orgs", "Organizations", 10],
    ["Contacts", "Contacts", 30],
    ["Deals", "Deals", 25],
  ] as const) {
    await nav.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expect.poll(() => page.getByRole("row").count()).toBeGreaterThan(minRows);
  }
  await nav.getByRole("link", { name: "Pipeline" }).click();
  await expect(page.getByRole("heading", { name: "Pipeline", level: 1 })).toBeVisible();
  await expect(page.getByTestId(/^card-/).first()).toBeVisible();
  expect(await page.getByRole("region").count()).toBe(6);
});

test("R-QA-2 deep links and unknown pages load without console errors", async ({ page, allowedConsole }) => {
  allowedConsole.push(/404/); // the missing record is a 404 on purpose
  await page.goto("/deals");
  await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
  await page.goto("/organizations/99999");
  await expect(page.getByRole("alert")).toContainText(/not found/i);
  await page.goto("/nowhere");
  await expect(page.getByText("Page not found")).toBeVisible();
});
