import { expect, test } from "./fixtures";

test("R-TBL-4 clicking outside a side panel or dialog closes it, clicking inside does not", async ({ page }) => {
  await page.goto("/organizations");
  const dialog = page.getByRole("dialog");
  const openers = [
    page.getByRole("button", { name: "Add organization" }),
    page.getByRole("button", { name: /^Delete / }).first(),
  ];
  for (const opener of openers) {
    await opener.click();
    await dialog.click({ position: { x: 20, y: 20 } });
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  }
});
