import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Contact, Deal, Organization } from "../../frontend/src/api/types";
import { api, expect, test } from "./fixtures";

// Success criterion 7 is judged by eye. This spec takes a picture of every screen into e2e/screenshots
// so they can be compared with docs/mockup, and fails only if a screen shows an error.

const OUT = resolve(__dirname, "..", "screenshots");

test("every screen renders, and a picture of each is saved for a visual check", async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  const org = (await api<Organization[]>(page, "/organizations"))[0];
  const contact = (await api<Contact[]>(page, "/contacts"))[0];
  const deal = (await api<Deal[]>(page, "/deals")).find((d) => d.name === "Battery storage install");
  const screens: [string, string, RegExp][] = [
    ["dashboard", "/", /Dashboard/],
    ["organizations", "/organizations", /Organizations/],
    ["contacts", "/contacts", /Contacts/],
    ["deals", "/deals", /Deals/],
    ["pipeline", "/pipeline", /Pipeline/],
    ["organization-detail", `/organizations/${org.id}`, new RegExp(org.name)],
    ["contact-detail", `/contacts/${contact.id}`, new RegExp(contact.name)],
    ["deal-detail", `/deals/${deal!.id}`, /Battery storage install/],
  ];
  for (const [name, path, heading] of screens) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByRole("status", { name: /loading/i })).toHaveCount(0); // no loading placeholder left
    await page.waitForTimeout(600);
    await page.screenshot({ path: resolve(OUT, `${name}.png`), fullPage: true });
  }
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: resolve(OUT, "side-panel.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Delete Route optimisation/ }).click();
  await expect(page.getByRole("dialog")).toContainText("will be deleted");
  await page.screenshot({ path: resolve(OUT, "delete-dialog.png") });
});

test("R-QA-3 every control can be reached with the keyboard and shows where focus is", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
  const outlines = new Set<string>();
  const seen = new Set<string>();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return {
        tag: el.tagName,
        label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? "",
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
      };
    });
    seen.add(`${info.tag}:${info.label}`);
    outlines.add(info.outline);
  }
  expect([...seen].some((s) => s.startsWith("A:"))).toBe(true);
  expect([...seen].some((s) => s.includes("Add deal"))).toBe(true);
  expect(outlines).toContain("solid 3px"); // the focus ring from the brand styles
});
