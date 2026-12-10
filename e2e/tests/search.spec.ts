import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const box = (page: Page) => page.getByRole("combobox", { name: "Search all records" });
const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("R-SRCH-1 R-SRCH-3 part of a name, in the wrong case, finds and opens each kind", async ({ page }) => {
  for (const [typed, name, path] of [
    ["RIGHTWAV", "Brightwave Energy", /\/organizations\/\d+$/],
    ["mAYA ok", "Maya Okafor", /\/contacts\/\d+$/],
    ["bAtTeRy", "Battery storage install", /\/deals\/\d+$/],
  ] as const) {
    await box(page).fill(typed);
    await page.getByRole("option", { name }).click();
    await expect(page).toHaveURL(path);
    await expect(title(page)).toHaveText(name);
  }
});

test("R-SRCH-3 the arrows keep the chosen result in sight in a long list", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await box(page).fill("a");
  await expect(page.getByRole("option").first()).toBeVisible();
  await box(page).press("ArrowUp");
  await expect(page.getByRole("option", { selected: true })).toBeInViewport();
});

test("R-SRCH-3 search works from the keyboard", async ({ page }) => {
  await box(page).fill("zzzz");
  await expect(page.getByRole("status").filter({ hasText: "No matches" })).toBeVisible();
  await box(page).fill("maya okafor");
  await expect(page.getByRole("option", { name: "Maya Okafor" })).toBeVisible();
  await box(page).press("Enter");
  await expect(title(page)).toHaveText("Maya Okafor");
});
