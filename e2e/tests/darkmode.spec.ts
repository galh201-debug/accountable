import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import type { Deal } from "../../frontend/src/api/types";
import { api, expect, test } from "./fixtures";

const SCREENSHOTS = resolve(__dirname, "..", "..", "docs", "changes", "dark-mode");

// Colors as Chrome reports them for the dark tokens in frontend/src/styles/base.css.
const DARK_PAGE = "rgb(4, 35, 46)";
const LIGHT_PAGE = "rgb(240, 244, 245)";
const DARK_PANEL = "rgb(0, 0, 0)";
const DARK_RAISED = "rgb(11, 28, 35)";
const DARK_GRID = "rgb(26, 58, 70)";
const DARK_MUTED = "rgb(147, 169, 177)";

const SECTIONS = [
  { path: "/", title: "Dashboard" },
  { path: "/organizations", title: "Organizations" },
  { path: "/contacts", title: "Contacts" },
  { path: "/deals", title: "Deals" },
  { path: "/pipeline", title: "Pipeline" },
];

const toggle = (page: Page) => page.getByRole("button", { name: "Dark mode" });
const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const colorOf = (page: Page, selector: string, property: "backgroundColor" | "color" | "stroke" | "fill") =>
  page
    .locator(selector)
    .first()
    .evaluate((el, prop) => getComputedStyle(el)[prop], property);

async function goDark(page: Page, path = "/") {
  await page.goto(path);
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
}

test("R-DARK-1 R-DARK-2 a new visitor sees light mode, with the toggle on every section and a detail page", async ({
  page,
}) => {
  const deal = (await api<Deal[]>(page, "/deals"))[0];
  for (const { path, title } of [...SECTIONS, { path: `/deals/${deal.id}`, title: deal.name }]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await expect(toggle(page)).toBeVisible();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
    expect(await pageColor(page)).toBe(LIGHT_PAGE);
  }
});

test("R-DARK-1 the toggle changes the page and the panels at once, and back, without a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue-won")).toBeVisible();
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));

  await toggle(page).click();
  expect(await pageColor(page)).toBe(DARK_PAGE);
  expect(await colorOf(page, ".panel", "backgroundColor")).toBe(DARK_PANEL);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  await toggle(page).click();
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
  expect(await colorOf(page, ".panel", "backgroundColor")).toBe("rgb(255, 255, 255)");
});

test("R-DARK-1 the toggle works from the keyboard", async ({ page }) => {
  await page.goto("/deals");
  await toggle(page).focus();
  await page.keyboard.press("Enter");
  expect(await pageColor(page)).toBe(DARK_PAGE);
  await page.keyboard.press("Space");
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
});

test("R-DARK-2 dark mode is still on after a reload, and is applied before the app starts", async ({
  page,
  allowedConsole,
}) => {
  await goDark(page, "/pipeline");
  await page.reload();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  expect(await pageColor(page)).toBe(DARK_PAGE);

  allowedConsole.push(/Failed to load resource/); // from the script blocked below
  // With the app's own script blocked, the page must already be dark: that is what stops a white flash.
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/pipeline");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  expect(await pageColor(page)).toBe(DARK_PAGE);
});

test("R-DARK-2 a toggle click sends nothing to the backend", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.method()} ${request.url()}`));
  await toggle(page).click();
  await toggle(page).click();
  expect(requests).toEqual([]);
});

test("R-DARK-3 R-QA-2 every section, a side panel and a delete dialog keep dark colors, with a clean console", async ({
  page,
}) => {
  await goDark(page);
  const rail = page.getByRole("navigation", { name: "Main" });
  for (const { path, title } of SECTIONS) {
    const link = path === "/" ? "Dashboard" : title === "Organizations" ? "Orgs" : title;
    await rail.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    expect(await pageColor(page)).toBe(DARK_PAGE);
  }

  await rail.getByRole("link", { name: "Deals" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deals");
  await page.getByRole("button", { name: "Add deal", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await colorOf(page, ".side", "backgroundColor")).toBe(DARK_RAISED);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /Delete Route optimisation/ }).click();
  await expect(page.getByRole("dialog")).toContainText("will be deleted");
  expect(await colorOf(page, ".dialog", "backgroundColor")).toBe(DARK_RAISED);
  await page.keyboard.press("Escape");

  await page.goto("/deals");
  expect(await pageColor(page)).toBe(DARK_PAGE); // still dark after a full page load
});

test("R-DARK-3 dashboard chart lines and labels use the dark colors", async ({ page }) => {
  await goDark(page);
  await expect(page.locator(".recharts-cartesian-grid line").first()).toBeAttached();
  expect(await colorOf(page, ".recharts-cartesian-grid line", "stroke")).toBe(DARK_GRID);
  expect(await colorOf(page, ".recharts-cartesian-axis-tick-value", "fill")).toBe(DARK_MUTED);
});

test("R-DARK-3 R-DARK-4 stage tags on the pipeline are readable in dark mode", async ({ page }) => {
  await goDark(page, "/pipeline");
  await expect(page.getByTestId(/^card-/).first()).toBeVisible();
  const contrasts = await page.locator(".chip").evaluateAll((chips) => {
    const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const luminance = (color: string) => {
      const [r, g, b] = channels(color).map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return chips.map((chip) => {
      const style = getComputedStyle(chip);
      const [hi, lo] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
      return (hi + 0.05) / (lo + 0.05);
    });
  });
  expect(contrasts).toHaveLength(6);
  for (const contrast of contrasts) expect(contrast).toBeGreaterThanOrEqual(4.5);
});

test("the dashboard and the pipeline in light and dark mode are saved for the change record", async ({ page }) => {
  mkdirSync(SCREENSHOTS, { recursive: true });
  for (const mode of ["light", "dark"]) {
    for (const [path, name] of [
      ["/", "dashboard"],
      ["/pipeline", "pipeline"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("status", { name: /loading/i })).toHaveCount(0);
      if (mode === "dark" && (await toggle(page).getAttribute("aria-pressed")) === "false") await toggle(page).click();
      await page.waitForTimeout(600); // charts finish drawing
      await page.screenshot({ path: resolve(SCREENSHOTS, `${name}-${mode}.png`), fullPage: true });
    }
  }
});
