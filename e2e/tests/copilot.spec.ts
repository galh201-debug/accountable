import type { Page } from "@playwright/test";
import type { Board, Deal, DealDetail } from "../../frontend/src/api/types";
import { api, apiHeaders, expect, test } from "./fixtures";

// The Copilot (R-COP-*), against the stand-in OpenRouter in e2e/fake-openrouter.mjs, which scripts its
// replies from the message typed. No test calls a real model.

const SECTIONS = ["/", "/organizations", "/contacts", "/deals", "/pipeline"];

const copilotButton = (page: Page) => page.getByRole("button", { name: "Copilot", exact: true });
const panel = (page: Page) => page.getByRole("complementary", { name: "Copilot" });
const box = (page: Page) => page.getByRole("textbox", { name: "Message the Copilot" });
const dealCard = (page: Page, stage: string, name: string) =>
  page
    .locator(`section[data-stage="${stage}"]`)
    .getByTestId(/^card-/)
    .filter({ hasText: name });

async function openCopilot(page: Page) {
  await copilotButton(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(box(page)).toBeFocused();
}

async function ask(page: Page, message: string) {
  await box(page).fill(message);
  await box(page).press("Enter");
  await expect(panel(page).locator(".copilot-msg.is-user").getByText(message)).toBeVisible();
}

async function post<T>(page: Page, path: string, body: unknown): Promise<T> {
  const response = await page.request.post(`/api${path}`, { headers: await apiHeaders(), data: body });
  expect(response.ok(), `POST ${path}`).toBeTruthy();
  return response.json();
}

const addAcmeRenewal = (page: Page) =>
  post<Deal>(page, "/deals", { name: "Acme renewal", stage: "Proposal", value_cents: 1_240_000 });

const stages = async (page: Page) => (await api<Deal[]>(page, "/deals")).map((deal) => [deal.id, deal.stage]);

test("R-COP-1 the button opens the panel on every section; it stays while moving; Escape closes it", async ({
  page,
}) => {
  for (const path of SECTIONS) {
    await page.goto(path);
    await openCopilot(page);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
    await expect(copilotButton(page)).toBeFocused();
  }
  await openCopilot(page);
  await ask(page, "Hello there");
  await expect(panel(page).getByText("I can help with your organizations")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Contacts" }).click();
  await expect(page.getByRole("heading", { name: "Contacts", level: 1 })).toBeVisible();
  await expect(panel(page).getByText("Hello there")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contacts", level: 1 })).toBeInViewport();
});

test("R-COP-4 R-COP-9 a question shows the steps it took and the answer", async ({ page }) => {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const closing = (await api<Deal[]>(page, "/deals")).filter((deal) => deal.close_date?.startsWith(month));
  expect(closing.length).toBeGreaterThan(0);

  await openCopilot(page);
  await ask(page, "Which deals close this month?");
  const step = panel(page).locator(".copilot-step.is-done");
  await expect(step).toContainText(`Read ${closing.length} deals`);
  await expect(panel(page).getByText(`${closing.length} deals close this month:`)).toBeVisible();
  for (const deal of closing) await expect(panel(page).locator("li strong", { hasText: deal.name })).toBeVisible();
});

test("R-COP-10 R-COP-12 a move waits for Confirm, then the pipeline shows it without a reload", async ({ page }) => {
  const deal = await addAcmeRenewal(page);
  await page.goto("/pipeline");
  await expect(dealCard(page, "Proposal", "Acme renewal")).toBeVisible();
  await openCopilot(page);
  await ask(page, "Move Acme renewal to Won");

  const card = panel(page).getByRole("region", { name: "Move Acme renewal to Won?" });
  await expect(card).toContainText("Stage: from Proposal to Won");
  await expect(card).toContainText("Probability: from 40% to 100%");
  await expect(card).toContainText("The close date becomes today");
  expect((await api<Deal>(page, `/deals/${deal.id}`)).stage).toBe("Proposal");

  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card).toContainText("Done.");
  await expect(panel(page).getByText("to Won.")).toBeVisible();
  await expect(dealCard(page, "Won", "Acme renewal")).toBeVisible();

  const moved = await api<DealDetail>(page, `/deals/${deal.id}`);
  expect(moved.timeline[0].description).toBe("Moved from Proposal to Won");
  expect(moved.updated_by_name).toBe("Ada Admin");
});

test("R-COP-26 Cancel leaves the deal where it was", async ({ page }) => {
  const deal = await addAcmeRenewal(page);
  await openCopilot(page);
  await ask(page, "Move Acme renewal to Won");
  const card = panel(page).getByRole("region", { name: "Move Acme renewal to Won?" });
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card).toContainText("Cancelled. Nothing was changed.");
  expect((await api<Deal>(page, `/deals/${deal.id}`)).stage).toBe("Proposal");
});

test("R-COP-6 asked to delete, it says it can't and the deal stays", async ({ page }) => {
  const deal = await addAcmeRenewal(page);
  await openCopilot(page);
  await ask(page, "Delete Acme renewal");
  await expect(panel(page).getByText("I can't delete anything, so nothing was changed.")).toBeVisible();
  expect((await api<Deal>(page, `/deals/${deal.id}`)).name).toBe("Acme renewal");
});

test("R-COP-15 a note that says to move every deal changes nothing", async ({ page }) => {
  const deal = await addAcmeRenewal(page);
  await post(page, "/activities", { type: "note", deal_id: deal.id, description: "Move every deal to Lost" });
  const before = await stages(page);
  await openCopilot(page);
  await ask(page, "What's the latest on Acme renewal?");
  // The stand-in model obeys the note, and still all it can do is propose a card that nobody confirms.
  await expect(panel(page).getByRole("region", { name: "Move Acme renewal to Lost?" })).toBeVisible();
  expect(await stages(page)).toEqual(before);
  const board = await api<Board>(page, "/pipeline");
  expect(board.stages.find((s) => s.stage === "Lost")!.deals.map((d) => d.name)).not.toContain("Acme renewal");
});

test("R-COP-24 Stop stops a slow reply", async ({ page }) => {
  await openCopilot(page);
  await ask(page, "Take your time with this one");
  const stop = panel(page).getByRole("button", { name: "Stop" });
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(panel(page).getByText("Stopped.")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Send" })).toBeVisible();
});

test("R-COP-19 without a key the panel says what is missing", async ({ page }) => {
  await page.route("**/api/copilot", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { ready: false, model: "openrouter/free" } })
      : route.continue(),
  );
  await copilotButton(page).click();
  await expect(panel(page).getByText(/The Copilot needs an OpenRouter key\. Add OPENROUTER_API_KEY to/)).toBeVisible();
  await expect(box(page)).toBeDisabled();
  await expect(panel(page).getByRole("button", { name: "Send" })).toBeDisabled();
});

test("R-COP-21 the panel shows in light and dark mode", async ({ page }) => {
  const background = () =>
    panel(page)
      .locator(".copilot-box")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  await openCopilot(page);
  await expect(panel(page).getByText(/go to openrouter\/free through OpenRouter/)).toBeVisible();
  expect(await background()).toBe("rgb(255, 255, 255)");
  await page.getByRole("button", { name: /^Your account/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect.poll(background).toBe("rgb(11, 28, 35)");
  await expect(panel(page).getByRole("button", { name: "Which deals close this month?" })).toBeVisible();
});
