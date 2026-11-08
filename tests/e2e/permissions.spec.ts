import { and, eq } from "drizzle-orm";
import { db } from "../../src/server/db";
import { memberships } from "../../src/server/db/schema";
import { cardColumnName, cardIn, column, createTeamBoard, dragTo, expect, pageFor, test, openBoard } from "./fixtures";

test("viewers get a read-only board", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["Read me"],
    extra: [{ name: "Val Viewer", role: "viewer" }],
  });
  const page = await pageFor(browser, team.extra["Val Viewer"]);
  await openBoard(page, team.url);

  await expect(page.getByText("View only")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add card" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add column" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /options/ })).toHaveCount(0);

  // Dragging does nothing.
  await dragTo(page, cardIn(page, "To do", "Read me"), column(page, "Done"));
  await expect(cardIn(page, "To do", "Read me")).toBeVisible();
  expect(await cardColumnName(team.board.id, "Read me")).toBe("To do");

  // The card opens read-only.
  await cardIn(page, "To do", "Read me").click();
  const dialog = page.getByTestId("card-dialog");
  await expect(dialog.getByRole("heading", { name: "Read me" })).toBeAttached();
  await expect(dialog.locator("p", { hasText: "Read me" })).toBeVisible();
  await expect(dialog.getByLabel("Card title")).toHaveCount(0);
  await expect(dialog.getByLabel("Write a comment")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Delete card" })).toHaveCount(0);
  await expect(dialog.getByLabel("Move to")).toHaveCount(0);

  // Members page: no management controls.
  await page.goto(`/w/${team.workspace.slug}/settings`);
  await expect(page.getByRole("heading", { name: "Invite people" })).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(0);
});

test("rolls back an optimistic move the server rejects", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["Will bounce"],
    extra: [{ name: "Demoted Dee", role: "member" }],
  });
  const dee = team.extra["Demoted Dee"];
  const page = await pageFor(browser, dee);
  await openBoard(page, team.url);

  // An owner demotes Dee to viewer while her board is still open with edit controls.
  await db
    .update(memberships)
    .set({ role: "viewer" })
    .where(and(eq(memberships.workspaceId, team.workspace.id), eq(memberships.userId, dee.id)));

  await dragTo(page, cardIn(page, "To do", "Will bounce"), column(page, "Done"));
  await expect(page.getByText("You don't have permission to do that.")).toBeVisible();
  await expect(cardIn(page, "To do", "Will bounce")).toBeVisible();
  await expect(column(page, "Done").getByTestId("card")).toHaveCount(0);
  expect(await cardColumnName(team.board.id, "Will bounce")).toBe("To do");
});

test("people outside the workspace cannot open its boards", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["Secret"] });
  const other = await createTeamBoard();
  const page = await pageFor(browser, other.owner);
  await page.goto(team.url);
  await expect(page.getByRole("heading", { name: /could not be found/ })).toBeVisible();
  const response = await page.request.get(`/api/boards/${team.board.id}/snapshot`);
  expect(response.status()).toBe(404);
});
