import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import type { Deal } from "../../frontend/src/api/types";
import { api, expect, test } from "./fixtures";

const SCREENSHOTS = resolve(__dirname, "..", "screenshots");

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

const account = (page: Page) => page.getByRole("button", { name: /^Your account/ });
const option = (page: Page, name: string) => page.getByRole("menuitemradio", { name });

async function choose(page: Page, theme: "Light" | "Dark") {
  await account(page).click();
  await option(page, theme).click();
}
const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const colorOf = (page: Page, selector: string, property: "backgroundColor" | "color" | "stroke" | "fill") =>
  page
    .locator(selector)
    .first()
    .evaluate((el, prop) => getComputedStyle(el)[prop], property);

async function goDark(page: Page, path = "/") {
  await page.goto(path);
  await choose(page, "Dark");
}

test("R-DARK-2 R-MENU-1 a new visitor sees light mode, with the menu on every section and a detail page", async ({
  page,
}) => {
  const deal = (await api<Deal[]>(page, "/deals"))[0];
  for (const { path, title } of [...SECTIONS, { path: `/deals/${deal.id}`, title: deal.name }]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await expect(account(page)).toBeVisible();
    expect(await pageColor(page)).toBe(LIGHT_PAGE);
  }
});

test("R-DARK-1 the menu changes the page and the panels at once, and back, without a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue-won")).toBeVisible();
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));

  await choose(page, "Dark");
  expect(await pageColor(page)).toBe(DARK_PAGE);
  expect(await colorOf(page, ".panel", "backgroundColor")).toBe(DARK_PANEL);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  await choose(page, "Light");
  expect(await pageColor(page)).toBe(LIGHT_PAGE);
  expect(await colorOf(page, ".panel", "backgroundColor")).toBe("rgb(255, 255, 255)");
});

test("R-DARK-1 the theme can be chosen from the keyboard", async ({ page }) => {
  await page.goto("/deals");
  await account(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  expect(await pageColor(page)).toBe(DARK_PAGE);
  await expect(account(page)).toBeFocused();
});

test("R-DARK-2 choosing a theme sends nothing to the backend", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.method()} ${request.url()}`));
  await choose(page, "Dark");
  await choose(page, "Light");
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

test("the dashboard and the pipeline in light and dark mode are saved for a visual check", async ({ page }) => {
  mkdirSync(SCREENSHOTS, { recursive: true });
  for (const mode of ["light", "dark"]) {
    for (const [path, name] of [
      ["/", "dashboard"],
      ["/pipeline", "pipeline"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("status", { name: /loading/i })).toHaveCount(0);
      if (mode === "dark") await choose(page, "Dark");
      await page.waitForTimeout(600); // charts finish drawing
      await page.screenshot({ path: resolve(SCREENSHOTS, `${name}-${mode}.png`), fullPage: true });
    }
  }
});
