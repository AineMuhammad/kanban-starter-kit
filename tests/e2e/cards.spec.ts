import { cardIn, column, createTeamBoard, expect, pageFor, test, openBoard, reloadBoard } from "./fixtures";

test("creates and edits a card with every field", async ({ browser }) => {
  const team = await createTeamBoard({
    extra: [{ name: "Mia Member", role: "member" }],
  });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  // Create
  const todo = column(page, "To do");
  await todo.getByRole("button", { name: "Add card" }).click();
  await todo.getByLabel("Card title").fill("Design the onboarding flow");
  await todo.getByLabel("Card title").press("Enter");
  await cardIn(page, "To do", "Design the onboarding flow").click();
  const dialog = page.getByTestId("card-dialog");
  await expect(dialog).toBeVisible();

  // Title
  await dialog.getByLabel("Card title").fill("Design the new onboarding flow");
  await dialog.getByLabel("Card title").press("Enter");

  // Markdown description with preview
  await dialog.getByRole("button", { name: "Add a more detailed description…" }).click();
  await dialog.getByRole("textbox", { name: "Description" }).fill("## Goals\n- **Fast** setup\n- [ ] Invite teammates");
  await dialog.getByRole("tab", { name: "preview" }).click();
  await expect(dialog.getByRole("heading", { name: "Goals" })).toBeVisible();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.locator("strong", { hasText: "Fast" })).toBeVisible();

  // Assignee
  await dialog.getByRole("button", { name: "Edit assignees" }).click();
  await page.getByRole("option", { name: /Mia Member/ }).click();
  await page.keyboard.press("Escape");

  // Label
  await dialog.getByRole("button", { name: "Edit labels" }).click();
  await page.getByRole("checkbox", { name: /Design/ }).click();
  await page.keyboard.press("Escape");

  // Due date
  await dialog.getByRole("button", { name: "Set date" }).click();
  await page.getByRole("button", { name: "Tomorrow" }).click();

  // Checklist
  await dialog.getByRole("button", { name: "Add item" }).click();
  await dialog.getByLabel("New checklist item").fill("Wireframes");
  await dialog.getByLabel("New checklist item").press("Enter");
  await dialog.getByLabel("New checklist item").fill("Prototype");
  await dialog.getByLabel("New checklist item").press("Enter");
  await dialog.getByRole("checkbox", { name: "Wireframes" }).check();
  await expect(dialog.getByText("1/2")).toBeVisible();

  // Comment
  await dialog.getByLabel("Write a comment").fill("Let's review this on *Friday*.");
  await dialog.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(dialog.getByTestId("comment").first()).toContainText("Let's review this on Friday.");

  // Activity log
  await dialog.getByRole("tab", { name: "Activity" }).click();
  const activity = dialog.getByTestId("activity");
  for (const text of [
    "added this card to To do",
    "renamed this card",
    "updated the description",
    "assigned Mia Member",
    "added Design label",
    "set the due date",
    "completed “Wireframes”",
    "commented",
  ]) {
    await expect(activity).toContainText(text);
  }

  // Everything survives a reload, and the tile shows the summary.
  await page.keyboard.press("Escape");
  await reloadBoard(page);
  const tile = cardIn(page, "To do", "Design the new onboarding flow");
  await expect(tile).toContainText("Design");
  await expect(tile).toContainText("1/2");
  await expect(tile).toContainText("1 comments");
  await expect(tile.getByText("Mia Member")).toBeAttached();
});

test("filters by assignee, label and due date, and keeps filters in the URL", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["Fix login bug", "Write docs", "Plan sprint"],
  });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  // Label "Fix login bug" as a Bug via the card dialog.
  await cardIn(page, "To do", "Fix login bug").click();
  await page.getByRole("button", { name: "Edit labels" }).click();
  await page.getByRole("checkbox", { name: /Bug/ }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Label" }).click();
  await page.getByRole("menuitemcheckbox", { name: /Bug/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Showing 1 of 3 cards")).toBeVisible();
  await expect(cardIn(page, "To do", "Write docs")).toBeHidden();
  await expect(page).toHaveURL(/label=/);

  await reloadBoard(page);
  await expect(page.getByText("Showing 1 of 3 cards")).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Assignee" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Unassigned" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Showing 3 of 3 cards")).toBeVisible();

  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Due" }).click();
  await page.getByRole("menuitemradio", { name: "Overdue" }).click();
  await expect(page.getByText("Showing 0 of 3 cards")).toBeVisible();
  await expect(column(page, "To do")).toContainText("No matching cards");
});

test("manages columns", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["Only card"] });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  await page.getByRole("button", { name: "Add column" }).click();
  await page.getByLabel("Column name").fill("Blocked");
  await page.getByLabel("Column name").press("Enter");
  await expect(column(page, "Blocked")).toBeVisible();
  await page.getByPlaceholder("Column name").press("Escape");

  await page.getByRole("button", { name: "Blocked options" }).click();
  await page.getByRole("menuitem", { name: "Rename column" }).click();
  await page.getByLabel("Column name").fill("On hold");
  await page.getByLabel("Column name").press("Enter");
  await expect(column(page, "On hold")).toBeVisible();

  await page.getByRole("button", { name: "On hold options" }).click();
  await page.getByRole("menuitem", { name: "Delete column" }).click();
  await page.getByRole("button", { name: "Delete column" }).click();
  await expect(column(page, "On hold")).toBeHidden();

  await reloadBoard(page);
  await expect(page.getByTestId("column")).toHaveCount(3);
});

test("Escape cancels an edit without closing the card, and a second Escape closes it", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["Stable title"] });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);
  await cardIn(page, "To do", "Stable title").click();
  const dialog = page.getByTestId("card-dialog");

  await dialog.getByLabel("Card title").fill("Discard me");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Card title")).toHaveValue("Stable title");

  await dialog.getByRole("button", { name: "Add a more detailed description…" }).click();
  await dialog.getByRole("textbox", { name: "Description" }).fill("Unsaved draft");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Description" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(cardIn(page, "To do", "Stable title")).toBeVisible();
  await expect(page).not.toHaveURL(/card=/);
});
