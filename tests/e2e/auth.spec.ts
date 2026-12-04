import { expect, test } from "@playwright/test";

const email = process.env.PLAYWRIGHT_AUTH_EMAIL;
const password = process.env.PLAYWRIGHT_AUTH_PASSWORD;

test("the public homepage remains accessible to signed-out visitors", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /ideas, projects/i }),
  ).toBeVisible();
});

test("anonymous visitors are redirected from the protected account page", async ({
  page,
}) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("anonymous visitors are redirected from the protected dashboard", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/dashboard");
});

test("a verified user can sign in and sign out", async ({ page }) => {
  test.skip(
    !email || !password,
    "Set PLAYWRIGHT_AUTH_EMAIL and PLAYWRIGHT_AUTH_PASSWORD for a dedicated verified test account.",
  );

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
