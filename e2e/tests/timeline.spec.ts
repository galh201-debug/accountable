import type { Page } from "@playwright/test";
import { expect, rowByName, test } from "./fixtures";

// Success criterion 5: the timeline, stage-change entries and follow-ups.

function iso(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function logActivity(page: Page, type: string, description: string, followUp?: string) {
  await page.getByRole("button", { name: "Log activity" }).click();
  const dialog = page.getByRole("dialog", { name: "Log activity" });
  await dialog.getByLabel(/^Type/).selectOption(type);
  await dialog.getByLabel("Description").fill(description);
  if (followUp) await dialog.getByLabel("Follow-up date").fill(followUp);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".timeline").getByText(description)).toBeVisible();
}

const entries = (page: Page) => page.locator(".timeline .tl");

async function openContact(page: Page, name: string) {
  await page.goto("/contacts");
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("R-DET-5 a note, a call and an email are logged on a contact, newest first", async ({ page }) => {
  await openContact(page, "Priya Nair");
  await logActivity(page, "note", "E2E first note");
  await page.waitForTimeout(1100); // timestamps are to the second
  await logActivity(page, "call", "E2E second call");
  await page.waitForTimeout(1100);
  await logActivity(page, "email", "E2E third email", iso(2));

  await expect(entries(page).nth(0)).toContainText("E2E third email");
  await expect(entries(page).nth(1)).toContainText("E2E second call");
  await expect(entries(page).nth(2)).toContainText("E2E first note");
  await expect(entries(page).nth(0)).toContainText("Due in 2 days");

  await page.reload(); // still there
  await expect(entries(page).nth(0)).toContainText("E2E third email");
});

test("R-DET-5 an activity can be edited and deleted", async ({ page }) => {
  await openContact(page, "Priya Nair");
  await logActivity(page, "note", "E2E to be edited");
  await page.getByRole("button", { name: "Edit note" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Edit activity" });
  await dialog.getByLabel("Description").fill("E2E edited text");
  await dialog.getByLabel(/^Type/).selectOption("call");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(entries(page).filter({ hasText: "E2E edited text" })).toContainText("call");
  await expect(page.getByText("E2E to be edited")).toHaveCount(0);

  await entries(page).filter({ hasText: "E2E edited text" }).getByRole("button", { name: "Delete call" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("E2E edited text")).toHaveCount(0);
});

test("R-DET-4 logging on a deal puts the activity at the top of the deal's timeline", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("link", { name: "Battery storage install" }).click();
  await logActivity(page, "call", "E2E deal call");
  await expect(entries(page).first()).toContainText("E2E deal call");
});

test("R-PIPE-3 changing the stage in the deal form adds an entry, also for Won and Lost", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("link", { name: "Seasonal menu supply" }).click();
  for (const [stage, text] of [
    ["Negotiation", "Moved from Qualified to Negotiation"],
    ["Won", "Moved from Negotiation to Won"],
    ["Lost", "Moved from Won to Lost"],
  ]) {
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByLabel(/^Stage/)
      .selectOption(stage);
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(entries(page).first()).toContainText(text);
    // automatic entries can't be edited or deleted
    await expect(entries(page).first().getByRole("button")).toHaveCount(0);
  }
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(rowByName(page, "Moved from Won to Lost")).toBeVisible();
});

test("R-DASH-5 a follow-up shows on the dashboard as upcoming or overdue until it is marked done", async ({ page }) => {
  await openContact(page, "Priya Nair");
  await logActivity(page, "call", "E2E upcoming follow-up", iso(1));
  await logActivity(page, "email", "E2E overdue follow-up", iso(-3));

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  const upcoming = page.getByTestId("follow-up").filter({ hasText: "E2E upcoming follow-up" });
  const overdue = page.getByTestId("follow-up").filter({ hasText: "E2E overdue follow-up" });
  await expect(upcoming).toContainText("Due tomorrow");
  await expect(overdue).toContainText("3 days overdue");
  await expect(overdue).toHaveClass(/late/);
  // overdue comes first
  const all = await page.getByTestId("follow-up").allTextContents();
  expect(all.findIndex((t) => t.includes("E2E overdue follow-up"))).toBeLessThan(
    all.findIndex((t) => t.includes("E2E upcoming follow-up")),
  );

  const tag = page.locator(".tag-warn");
  const overdueBefore = Number((await tag.textContent())!.match(/\d+/)![0]);
  await overdue.getByRole("button", { name: /Mark done/ }).click();
  await expect(overdue).toHaveCount(0);
  await expect(tag).toHaveText(`${overdueBefore - 1} overdue`);
  await upcoming.getByRole("button", { name: /Mark done/ }).click();
  await expect(upcoming).toHaveCount(0);
});

test("R-DET-6 a follow-up is marked done on the timeline, and the mark can be undone", async ({ page }) => {
  await openContact(page, "Priya Nair");
  await logActivity(page, "note", "E2E follow-up toggle", iso(4));
  const entry = entries(page).filter({ hasText: "E2E follow-up toggle" });
  await expect(entry).toContainText("Due in 4 days");
  await entry.getByRole("button", { name: "Mark done" }).click();
  await expect(entry).toContainText("Follow-up done");
  await page.reload();
  await expect(entries(page).filter({ hasText: "E2E follow-up toggle" })).toContainText("Follow-up done");
  await entries(page).filter({ hasText: "E2E follow-up toggle" }).getByRole("button", { name: "Undo" }).click();
  await expect(entries(page).filter({ hasText: "E2E follow-up toggle" })).toContainText("Due in 4 days");
});
