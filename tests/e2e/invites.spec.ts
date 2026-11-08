import { createTeamBoard, createUser, expect, pageFor, test } from "./fixtures";

test("owner invites by email and the invitee joins with the chosen role", async ({ browser }) => {
  const team = await createTeamBoard();
  const invitee = await createUser("Ivy Invitee");
  const owner = await pageFor(browser, team.owner);
  await owner.goto(`/w/${team.workspace.slug}/settings`);

  await owner.getByLabel("Email address").fill(invitee.email);
  await owner.getByLabel("Role", { exact: true }).selectOption("viewer");
  await owner.getByRole("button", { name: "Send invite" }).click();
  const link = await owner.getByTestId("invite-link").textContent();
  expect(link).toContain("/invite/");
  await expect(owner.getByText(invitee.email, { exact: true })).toBeVisible();

  // A different account cannot use it.
  const stranger = await pageFor(browser, await createUser("Sam Stranger"));
  await stranger.goto(link!);
  await expect(stranger.getByText(`This invite is for ${invitee.email}`)).toBeVisible();

  // The invited account can.
  const page = await pageFor(browser, invitee);
  await page.goto(link!);
  await expect(page.getByRole("heading", { name: `Join ${team.workspace.name}` })).toBeVisible();
  await page.getByRole("button", { name: "Accept invite" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${team.workspace.slug}$`));
  await page.getByRole("link", { name: /Launch plan/ }).click();
  await expect(page.getByText("View only")).toBeVisible();

  // The link is single-use.
  await page.goto(link!);
  await expect(page.getByRole("heading", { name: "This invite was already used" })).toBeVisible();

  // The owner sees the new member and can promote them.
  await owner.reload();
  await owner.getByLabel("Role for Ivy Invitee").selectOption("member");
  await expect(owner.getByText("Ivy Invitee is now member")).toBeVisible();
});

test("signed-out invitees are sent to sign in first", async ({ page, browser }) => {
  const team = await createTeamBoard();
  const owner = await pageFor(browser, team.owner);
  await owner.goto(`/w/${team.workspace.slug}/settings`);
  await owner.getByLabel("Email address").fill("later@example.test");
  await owner.getByRole("button", { name: "Send invite" }).click();
  const link = (await owner.getByTestId("invite-link").textContent())!;

  await page.goto(link);
  await page.getByRole("link", { name: "Sign in to accept" }).click();
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Finvite%2F/);
});
