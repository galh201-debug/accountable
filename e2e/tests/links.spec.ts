import type { Contact, Deal } from "../../frontend/src/api/types";
import { api, expect, rowByName, test } from "./fixtures";

// Success criterion 3: filter contacts by status, and each record's page shows what it links to.

test("R-TBL-3 the contacts status filter shows only that status", async ({ page }) => {
  const contacts = await api<Contact[]>(page, "/contacts");
  await page.goto("/contacts");
  for (const [button, status] of [
    ["Lead", "lead"],
    ["Qualified", "qualified"],
    ["Customer", "customer"],
  ] as const) {
    await page.getByRole("button", { name: button, exact: true }).click();
    const expected = contacts.filter((c) => c.status === status).length;
    await expect(page.getByRole("row")).toHaveCount(expected + 1);
    const statusCells = await page.locator("tbody td:nth-child(6)").allTextContents();
    expect(new Set(statusCells.map((s) => s.trim()))).toEqual(new Set([status]));
  }
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByRole("row")).toHaveCount(contacts.length + 1);
});

test("R-DET-1 an organization page lists its contacts and deals, each linking to its page", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("link", { name: "Cobalt Software" }).click();
  await expect(page.getByRole("heading", { name: "Cobalt Software", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contacts" })).toBeVisible();
  await page.getByRole("link", { name: /Naomi Fischer/ }).click();
  await expect(page.getByRole("heading", { name: "Naomi Fischer", level: 1 })).toBeVisible();
});

test("R-DET-2 a contact page shows its organization, deals and timeline", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("link", { name: "Naomi Fischer" }).click();
  await expect(page.getByRole("heading", { name: "Naomi Fischer", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cobalt Software" })).toBeVisible(); // organization
  await expect(page.getByRole("heading", { name: "Deals" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Platform licence renewal/ }).first()).toBeVisible(); // her deal
  await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log activity" })).toBeVisible();
  await page.getByRole("link", { name: "Cobalt Software" }).click();
  await expect(page.getByRole("heading", { name: "Cobalt Software", level: 1 })).toBeVisible();
});

test("R-DET-3 a deal page shows its details, organization, main contact and timeline", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("link", { name: "Clinic scheduling system" }).click();
  await expect(page.getByRole("heading", { name: "Clinic scheduling system", level: 1 })).toBeVisible();
  await expect(page.getByText("$54,000 USD").first()).toBeVisible();
  await expect(page.getByText("Won").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Lumen Health Partners" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Amir Haddad" })).toBeVisible();
  await expect(page.getByText("Moved from Negotiation to Won")).toBeVisible(); // seeded stage-change entry
  await page.getByRole("link", { name: "Amir Haddad" }).click();
  await expect(page.getByRole("heading", { name: "Amir Haddad", level: 1 })).toBeVisible();
});

test("deleting from a detail page asks first and returns to the list", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("link", { name: "Arthur Pell" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("will be deleted");
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contacts", level: 1 })).toBeVisible();
  await expect(rowByName(page, "Arthur Pell")).toHaveCount(0);
});

test("R-DATA-6 deleting a contact clears it from its deals, which stay", async ({ page }) => {
  const deals = await api<Deal[]>(page, "/deals");
  const deal = deals.find((d) => d.name === "Fleet tracking rollout");
  expect(deal!.contact_name).toBe("Maya Okafor");
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Delete Maya Okafor" }).click();
  await expect(page.getByRole("dialog")).toContainText("deal");
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rowByName(page, "Maya Okafor")).toHaveCount(0);
  await page.goto("/deals");
  await expect(rowByName(page, "Fleet tracking rollout")).toContainText("None");
});
