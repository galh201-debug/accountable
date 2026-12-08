import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { DB_PATH } from "../playwright.config";
import type { Organization } from "../../frontend/src/api/types";
import { expect, test } from "./fixtures";

const ROOT = resolve(__dirname, "..", "..");

test("R-RUN-4 the app works with the outside network blocked, and uses its bundled fonts", async ({
  page,
  context,
}) => {
  const outside: string[] = [];
  await context.route(/^(?!http:\/\/127\.0\.0\.1).*/, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  await expect(page.getByTestId("tile-revenue-won")).toContainText("USD");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pipeline" }).click();
  await expect(page.getByTestId(/^card-/).first()).toBeVisible();
  expect(outside, "nothing is loaded from the internet").toEqual([]);

  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return ["400 14px 'Instrument Sans'", "600 14px 'Instrument Sans'", "500 14px 'JetBrains Mono'"].map((f) =>
      document.fonts.check(f),
    );
  });
  expect(fonts).toEqual([true, true, true]);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")),
  );
  expect(loaded).toEqual(expect.arrayContaining(["Instrument Sans", "JetBrains Mono"]));
});

test("R-DATA-1 a change survives a backend restart", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await page.getByRole("dialog").getByLabel(/^Name/).fill("Survives Restart Ltd");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Survives Restart Ltd" })).toBeVisible();

  // A second backend process, started fresh on the same database file, is what a restart looks like.
  const port = 8766;
  const child = spawn("uv", ["run", "uvicorn", "backend.app.main:app_from_env", "--factory", "--port", String(port)], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_DB: DB_PATH, ACCOUNTABLE_TESTING: "1" },
    stdio: "ignore",
  });
  try {
    let organizations: Organization[] = [];
    await expect
      .poll(
        async () => {
          try {
            organizations = await (await fetch(`http://127.0.0.1:${port}/api/organizations`)).json();
            return organizations.some((o) => o.name === "Survives Restart Ltd");
          } catch {
            return false;
          }
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    expect(organizations.length).toBeGreaterThan(10); // the sample data was not seeded over it
  } finally {
    child.kill();
  }
});
