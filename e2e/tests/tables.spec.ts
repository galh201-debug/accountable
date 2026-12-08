import type { Page } from "@playwright/test";
import type { Contact, Deal, Organization } from "../../frontend/src/api/types";
import { api, expect, resetData, rowByName, test } from "./fixtures";

// Success criterion 2: add, search, sort, edit and delete in every table, kept after a refresh.

const nav = (page: Page, link: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: link }).click();
const panel = (page: Page) => page.getByRole("dialog");
const save = (page: Page) => panel(page).getByRole("button", { name: "Save" }).click();
const firstColumn = (page: Page) =>
  page
    .getByRole("row")
    .filter({ has: page.getByRole("cell") })
    .locator("td:first-child");

async function confirmDelete(page: Page) {
  await panel(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(panel(page)).toBeHidden();
}

test("R-TBL-1 organizations: add, search, sort, edit, delete, and every change survives a refresh", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "Orgs");

  // Add
  await page.getByRole("button", { name: "Add organization" }).click();
  await panel(page).getByLabel(/^Name/).fill("Zeta Test Org");
  await panel(page).getByLabel("Industry").fill("Aerospace");
  await save(page);
  await expect(rowByName(page, "Zeta Test Org")).toBeVisible();

  // Search narrows as you type, and clears back
  const search = page.getByRole("searchbox", { name: /search organizations/i });
  await search.fill("zeta");
  await expect(page.getByRole("row")).toHaveCount(2); // header and one row
  await search.fill("aerospace"); // matches on industry too
  await expect(rowByName(page, "Zeta Test Org")).toBeVisible();
  await search.fill("no such company");
  await expect(page.getByText("No matches")).toBeVisible();
  await search.fill("");

  // Sort: click a heading, click again to reverse
  await page.getByRole("button", { name: "Name" }).click(); // the table starts sorted by name ascending, so this reverses it
  await expect(firstColumn(page).first()).toContainText("Zeta Test Org");
  await page.getByRole("button", { name: "Name" }).click();
  await expect(firstColumn(page).first()).not.toContainText("Zeta Test Org");

  // Edit
  await page.getByRole("button", { name: "Edit Zeta Test Org" }).click();
  await panel(page).getByLabel(/^Name/).fill("Zeta Renamed");
  await save(page);
  await expect(rowByName(page, "Zeta Renamed")).toBeVisible();
  await expect(rowByName(page, "Zeta Test Org")).toHaveCount(0);

  // Kept after a refresh
  await page.reload();
  await expect(rowByName(page, "Zeta Renamed")).toBeVisible();

  // Delete asks first
  await page.getByRole("button", { name: "Delete Zeta Renamed" }).click();
  await expect(panel(page)).toContainText("Delete Zeta Renamed?");
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(rowByName(page, "Zeta Renamed")).toBeVisible();
  await page.getByRole("button", { name: "Delete Zeta Renamed" }).click();
  await confirmDelete(page);
  await expect(rowByName(page, "Zeta Renamed")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Organizations", level: 1 })).toBeVisible();
  await expect(rowByName(page, "Zeta Renamed")).toHaveCount(0);
});

test("R-TBL-4 a required field is flagged next to the field and nothing is saved", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  await save(page);
  await expect(panel(page).getByText("Name is required")).toBeVisible();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page)).toBeHidden();
});

test("R-DATA-4 deleting an organization keeps its contacts and deals, unlinked, and the dialog says how many", async ({
  page,
}) => {
  const orgs = await api<Organization[]>(page, "/organizations");
  const target = orgs.find((o) => o.name === "Northwind Logistics");
  const impact = await api<{ contacts: number; deals: number }>(page, `/organizations/${target!.id}/delete-impact`);
  expect(impact.contacts).toBeGreaterThan(0);
  expect(impact.deals).toBeGreaterThan(0);
  const contactsBefore = (await api<Contact[]>(page, "/contacts")).length;
  const dealsBefore = (await api<Deal[]>(page, "/deals")).length;

  await page.goto("/organizations");
  await page.getByRole("button", { name: "Delete Northwind Logistics" }).click();
  // R-TBL-5: the dialog says what will happen, with the counts
  await expect(panel(page)).toContainText(
    `${impact.contacts} contact${impact.contacts === 1 ? "" : "s"} and ${impact.deals} deal${impact.deals === 1 ? "" : "s"} will be kept and unlinked`,
  );
  await confirmDelete(page);
  await expect(rowByName(page, "Northwind Logistics")).toHaveCount(0);

  expect((await api<Contact[]>(page, "/contacts")).length).toBe(contactsBefore);
  expect((await api<Deal[]>(page, "/deals")).length).toBe(dealsBefore);
  await nav(page, "Contacts");
  await expect(rowByName(page, "Maya Okafor")).toContainText("No organization");
  await nav(page, "Deals");
  await expect(rowByName(page, "Fleet tracking rollout")).toContainText("No organization");
});

test("R-RUN-3 the reset command brings back the sample data", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Delete Northwind Logistics" }).click();
  await confirmDelete(page);
  await expect(rowByName(page, "Northwind Logistics")).toHaveCount(0);
  resetData(); // the same command as `npm run seed`
  await page.reload();
  await expect(rowByName(page, "Northwind Logistics")).toBeVisible();
});

test("R-TBL-1 contacts: add, edit the status, search, sort and delete", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  await panel(page).getByLabel(/^Name/).fill("Zed Contact");
  await panel(page).getByLabel("Email").fill("zed@example.com");
  await panel(page).getByLabel("Organization").selectOption({ label: "Cobalt Software" });
  await save(page);
  await expect(rowByName(page, "Zed Contact")).toContainText("lead");
  await expect(rowByName(page, "Zed Contact")).toContainText("Cobalt Software");

  await page.getByRole("button", { name: "Edit Zed Contact" }).click();
  await panel(page)
    .getByLabel(/^Status/)
    .selectOption("customer");
  await save(page);
  await expect(rowByName(page, "Zed Contact")).toContainText("customer");

  // sort by status, both directions
  await page.getByRole("button", { name: "Status" }).click();
  const first = await firstColumn(page).first().textContent();
  await page.getByRole("button", { name: "Status" }).click();
  expect(await firstColumn(page).first().textContent()).not.toBe(first);

  await page.getByRole("searchbox").fill("zed@example");
  await expect(rowByName(page, "Zed Contact")).toBeVisible();
  await page.reload();
  await page.getByRole("searchbox").fill("zed");
  await expect(rowByName(page, "Zed Contact")).toContainText("customer"); // still there after a refresh

  await page.getByRole("button", { name: "Delete Zed Contact" }).click();
  await expect(panel(page)).toContainText("0 activities will be deleted");
  await confirmDelete(page);
  await expect(rowByName(page, "Zed Contact")).toHaveCount(0);
});

test("R-TBL-1 deals: add, edit, search, sort and delete, with value in dollars", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  await panel(page).getByLabel(/^Name/).fill("Zeta deal");
  await panel(page)
    .getByLabel(/^Stage/)
    .selectOption("Proposal");
  await panel(page)
    .getByLabel(/^Value/)
    .fill("12400.50");
  await panel(page).getByLabel("Expected close date").fill("2030-01-15");
  await save(page);
  const row = rowByName(page, "Zeta deal");
  await expect(row).toContainText("$12,400.50 USD");
  await expect(row).toContainText("Proposal");
  await expect(row).toContainText("40%");
  await expect(row).toContainText("15 Jan 2030");
  await expect(row.getByText("Late")).toHaveCount(0);

  await page.getByRole("button", { name: "Value" }).click();
  const values = await page.locator("tbody tr td:nth-child(5)").allTextContents();
  const numbers = values.map((v) => Number(v.replace(/[^0-9.]/g, "")));
  expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  await page.getByRole("button", { name: "Value" }).click();
  const reversed = (await page.locator("tbody tr td:nth-child(5)").allTextContents()).map((v) =>
    Number(v.replace(/[^0-9.]/g, "")),
  );
  expect(reversed).toEqual([...reversed].sort((a, b) => b - a));

  await page.getByRole("button", { name: "Edit Zeta deal" }).click();
  await panel(page)
    .getByLabel(/^Value/)
    .fill("500");
  await save(page);
  await expect(rowByName(page, "Zeta deal")).toContainText("$500 USD");

  await page.reload();
  await page.getByRole("searchbox").fill("proposal"); // search matches the stage text
  await expect(rowByName(page, "Zeta deal")).toContainText("$500 USD");
  await page.getByRole("button", { name: "Delete Zeta deal" }).click();
  await confirmDelete(page);
  await expect(rowByName(page, "Zeta deal")).toHaveCount(0);
});

test("R-REC-2 editing the stage in the deal form changes the probability and the list shows both", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("searchbox").fill("Seasonal menu supply");
  await expect(rowByName(page, "Seasonal menu supply")).toContainText("20%");
  await page.getByRole("button", { name: "Edit Seasonal menu supply" }).click();
  await panel(page)
    .getByLabel(/^Stage/)
    .selectOption("Negotiation");
  await expect(panel(page).getByLabel(/^Probability/)).toHaveValue("70");
  await save(page);
  await expect(rowByName(page, "Seasonal menu supply")).toContainText("Negotiation");
  await expect(rowByName(page, "Seasonal menu supply")).toContainText("70%");
});

test("R-TBL-6 late deals stand out in the table", async ({ page }) => {
  const late = (await api<Deal[]>(page, "/deals")).filter((d) => d.late);
  expect(late.length).toBeGreaterThanOrEqual(3);
  await page.goto("/deals");
  await expect(page.locator("tbody").getByText("Late", { exact: true })).toHaveCount(late.length);
  const color = await rowByName(page, late[0].name)
    .locator(".date-late")
    .evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe("rgb(196, 42, 82)"); // Raspberry ink, readable on white
});
