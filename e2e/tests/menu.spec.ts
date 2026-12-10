import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const account = (page: Page) => page.getByRole("button", { name: "Your account: Ada Admin" });
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

async function choose(page: Page, name: string) {
  await account(page).click();
  await page.getByRole("menuitemradio", { name }).click();
}

test("R-DARK-2 Dark is still on after a reload", async ({ page }) => {
  await choose(page, "Dark");
  await page.reload();
  await expect(account(page)).toBeVisible();
  expect(await theme(page)).toBe("dark");
});

test("R-DARK-2 System follows the device, while open and before the app starts", async ({ page, allowedConsole }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await choose(page, "System");
  expect(await theme(page)).toBe("light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => theme(page)).toBe("dark");

  allowedConsole.push(/Failed to load resource/); // from the script blocked below
  // With the app's own script blocked, the page must already be dark: that is what stops a white flash.
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.reload();
  expect(await theme(page)).toBe("dark");
});

test("R-MENU-2 R-MENU-3 the menu works from the keyboard, and signing out stays signed out", async ({ page }) => {
  await account(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
