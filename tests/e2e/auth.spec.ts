import { createUser, expect, magicLink, test } from "./fixtures";

test("signs in with an email link, creates a workspace and a first board", async ({ page }) => {
  const email = `new.user.${Date.now()}@example.test`;

  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page).toHaveURL(/\/sign-in\/check-email$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // Follow a magic link for that address (the email itself goes to the server console in tests).
  await page.goto(await magicLink(email));
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByLabel("Workspace name").fill("Rocket Labs");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "No boards yet" })).toBeVisible();

  await page.getByRole("button", { name: "New board" }).click();
  await page.getByLabel("Board name").fill("Sprint 1");
  await page.getByRole("button", { name: "Create board" }).click();

  await expect(page.getByRole("heading", { name: "Sprint 1" })).toBeVisible();
  for (const name of ["To do", "In progress", "Done"]) await expect(page.getByRole("region", { name })).toBeVisible();
});

test("rejects an invalid email and an expired link", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill("not-an-email");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();

  const user = await createUser("Expired Link");
  const link = await magicLink(user.email);
  await page.goto(link);
  await page.context().clearCookies();
  await page.goto(link); // single use
  await expect(page.getByText(/expired or was already used/)).toBeVisible();
});

test("sends signed-out visitors to sign in and back", async ({ page }) => {
  await page.goto("/w/some-workspace");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fw%2Fsome-workspace/);
});
