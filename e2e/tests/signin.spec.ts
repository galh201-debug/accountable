import { ADA, expect, signIn, test } from "./fixtures";

test.use({ signedIn: false });

const signInButton = { name: "Sign in" } as const;

test("R-AUTH-7 signed out, each page shows sign-in and the API refuses", async ({ page }) => {
  for (const path of ["/", "/organizations", "/contacts/1", "/deals", "/pipeline"]) {
    await page.goto(path);
    await expect(page.getByRole("button", signInButton)).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }
  for (const path of ["/organizations", "/contacts", "/deals", "/pipeline", "/dashboard", "/me"]) {
    expect((await page.request.get(`/api${path}`)).status(), path).toBe(401);
  }
});

test("R-AUTH-7 a wrong password says so", async ({ page, allowedConsole }) => {
  allowedConsole.push(/status of 400/); // Supabase's answer to a wrong password
  await page.goto("/");
  await page.getByLabel("Email").fill(ADA.email);
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", signInButton).click();
  await expect(page.getByRole("alert")).toContainText("don't match");
});

test("R-AUTH-8 sign in at any address, and stay signed in after a reload", async ({ page }) => {
  await page.goto("/deals");
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Deals", level: 1 })).toBeVisible();
});
