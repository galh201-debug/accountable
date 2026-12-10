import { ADA, BEN, expect, signIn, test } from "./fixtures";

test("R-WHO-6 one person adds a record, another edits it, and both names show", async ({ page, browser }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await page.getByRole("dialog").getByLabel(/^Name/).fill("Shared Works");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "Shared Works" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shared Works");
  const address = new URL(page.url()).pathname;

  // The second person, in a browser of their own.
  const other = await (await browser.newContext()).newPage();
  await other.goto(address);
  await signIn(other, BEN);
  await other.getByRole("button", { name: "Edit" }).click();
  await other.getByRole("dialog").getByLabel("Industry").fill("Retail");
  await other.getByRole("dialog").getByRole("button", { name: "Save" }).click();

  const fact = (label: string) => other.getByText(label, { exact: true }).locator("..");
  await expect(fact("Added by")).toContainText(ADA.name);
  await expect(fact("Last changed by")).toContainText(BEN.name);
  await other.context().close();
});

test("R-WHO-3 an activity shows its author", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("link", { name: "Maya Okafor" }).click();
  await page.getByRole("button", { name: "Log activity" }).click();
  await page.getByRole("dialog").getByLabel("Description").fill("Signed in and wrote this");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  const entry = page.locator(".tl").filter({ hasText: "Signed in and wrote this" });
  await expect(entry).toContainText(`Added by ${ADA.name}`);
});
