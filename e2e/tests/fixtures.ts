import { expect, test as base, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { DB_PATH } from "../playwright.config";

const ROOT = resolve(__dirname, "..", "..");

/** Reset the test database to the sample data, the same way `npm run seed` does. */
export function resetData() {
  execFileSync("uv", ["run", "python", "-m", "backend.app.cli_seed"], {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_DB: DB_PATH, ACCOUNTABLE_TESTING: "1" },
    stdio: "pipe",
  });
}

interface Fixtures {
  /** Console messages that this test expects (for example a request it makes fail on purpose). */
  allowedConsole: RegExp[];
}

/**
 * Every test starts from the sample data, and fails if the browser console shows an error (R-QA-2).
 */
export const test = base.extend<Fixtures>({
  // A function, so that every test gets its own list. Playwright insists that its first argument is an
  // object pattern and lint rejects an empty one, so it names a cheap built-in fixture it has no use for.
  allowedConsole: async ({ browserName }, use) => {
    void browserName;
    await use([]);
  },
  page: async ({ page, allowedConsole }, use) => {
    resetData();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(`Uncaught: ${error.message}`));
    await use(page);
    const unexpected = errors.filter((text) => !allowedConsole.some((pattern) => pattern.test(text)));
    expect(unexpected, "R-QA-2: the browser console should show no errors").toEqual([]);
  },
});

export { expect };

export async function api<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api${path}`);
  expect(response.ok(), `GET ${path}`).toBeTruthy();
  return response.json();
}

export const rowByName = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });

export const money = (page: Page, testId: string) => page.getByTestId(testId);

/** Read "$12,400 USD" into dollars. */
export function dollars(text: string | null): number {
  return Number((text ?? "").replace(/[^0-9.]/g, ""));
}
