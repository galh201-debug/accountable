import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { resolve } from "node:path";
import { APP_ENV } from "../playwright.config";
import type { Organization } from "../../frontend/src/api/types";
import { apiHeaders, expect, test } from "./fixtures";

const ROOT = resolve(__dirname, "..", "..");

/** A port nothing is using, so a server left over from an earlier run can't answer for the new one. */
function freePort(): Promise<number> {
  return new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => done(port));
    });
  });
}

/** On Windows, stopping `uv` leaves the server it started running, so stop the whole tree. */
function stop(child: ChildProcess) {
  if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
  else child.kill();
}

// The stand-in Supabase is on this computer, so nothing here needs the internet.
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
  const port = await freePort();
  const child = spawn("uv", ["run", "uvicorn", "backend.app.main:app_from_env", "--factory", "--port", String(port)], {
    cwd: ROOT,
    env: { ...process.env, ...APP_ENV },
    stdio: "ignore",
  });
  try {
    const headers = await apiHeaders();
    let organizations: Organization[] = [];
    await expect
      .poll(
        async () => {
          try {
            organizations = await (await fetch(`http://127.0.0.1:${port}/api/organizations`, { headers })).json();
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
    stop(child);
  }
});
