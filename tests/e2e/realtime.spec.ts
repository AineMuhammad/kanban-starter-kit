import { and, eq } from "drizzle-orm";
import { db } from "../../src/server/db";
import { cards } from "../../src/server/db/schema";
import { moveCard } from "../../src/server/services/cards";
import {
  cardIn,
  column,
  createTeamBoard,
  dragTo,
  expect,
  pageFor,
  test,
  titlesIn,
  openBoard,
  reloadBoard,
} from "./fixtures";

test("syncs changes live between two users", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["Shared card"],
    extra: [{ name: "Max Member", role: "member" }],
  });
  const alice = await pageFor(browser, team.owner);
  const max = await pageFor(browser, team.extra["Max Member"]);
  await Promise.all([openBoard(alice, team.url), openBoard(max, team.url)]);

  // Owner creates a card; member sees it.
  const todo = column(alice, "To do");
  await todo.getByRole("button", { name: "Add card" }).click();
  await todo.getByLabel("Card title").fill("Created by owner");
  await todo.getByLabel("Card title").press("Enter");
  await expect(cardIn(max, "To do", "Created by owner")).toBeVisible();

  // Member moves a card; owner sees it.
  await dragTo(max, cardIn(max, "To do", "Shared card"), column(max, "Done"));
  await expect(cardIn(alice, "Done", "Shared card")).toBeVisible();

  // Member comments; owner's open dialog updates.
  await cardIn(alice, "Done", "Shared card").click();
  await cardIn(max, "Done", "Shared card").click();
  await max.getByLabel("Write a comment").fill("Shipped!");
  await max.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(alice.getByTestId("card-dialog").getByTestId("comment")).toContainText("Shipped!");
});

test("syncs across tabs of the same user", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["Tab card"] });
  const first = await pageFor(browser, team.owner);
  const second = await first.context().newPage();
  await Promise.all([openBoard(first, team.url), openBoard(second, team.url)]);

  await cardIn(first, "To do", "Tab card").click();
  await first.getByLabel("Card title").fill("Renamed in tab one");
  await first.getByLabel("Card title").press("Enter");
  await expect(cardIn(second, "To do", "Renamed in tab one")).toBeVisible();
});

test("two users moving cards at the same time end up with the same order", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["A", "B", "C", "D"],
    extra: [{ name: "Max Member", role: "member" }],
  });
  const max = team.extra["Max Member"];
  const ownerPage = await pageFor(browser, team.owner);
  const memberPage = await pageFor(browser, max);
  await Promise.all([openBoard(ownerPage, team.url), openBoard(memberPage, team.url)]);

  // Both users drop a card into the same gap in "In progress" at the same moment.
  await Promise.all([
    dragTo(ownerPage, cardIn(ownerPage, "To do", "A"), column(ownerPage, "In progress")),
    dragTo(memberPage, cardIn(memberPage, "To do", "B"), column(memberPage, "In progress")),
  ]);
  // Meanwhile a third change arrives from the server side.
  const inProgress = team.columns[1];
  const [cardC] = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.boardId, team.board.id), eq(cards.title, "C")));
  await moveCard(team.owner.id, {
    cardId: cardC.id,
    toColumnId: inProgress.id,
    placement: { afterId: null },
  });

  await expect.poll(() => titlesIn(ownerPage, "In progress")).toHaveLength(3);
  await expect.poll(() => titlesIn(memberPage, "In progress")).toHaveLength(3);
  const ownerOrder = await titlesIn(ownerPage, "In progress");
  await expect.poll(() => titlesIn(memberPage, "In progress")).toEqual(ownerOrder);
  expect(ownerOrder[0]).toBe("C");
  expect([...ownerOrder].sort()).toEqual(["A", "B", "C"]);
  expect(await titlesIn(ownerPage, "To do")).toEqual(["D"]);

  // And a fresh load agrees with what both live clients converged on.
  await reloadBoard(ownerPage);
  expect(await titlesIn(ownerPage, "In progress")).toEqual(ownerOrder);
});
