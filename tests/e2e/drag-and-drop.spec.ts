import {
  cardColumnName,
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

test("drags a card to another column with the mouse", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["Alpha", "Beta", "Gamma"] });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  await dragTo(page, cardIn(page, "To do", "Beta"), column(page, "In progress"));
  await expect(cardIn(page, "In progress", "Beta")).toBeVisible();
  await expect.poll(() => cardColumnName(team.board.id, "Beta")).toBe("In progress");

  await reloadBoard(page);
  expect(await titlesIn(page, "To do")).toEqual(["Alpha", "Gamma"]);
  expect(await titlesIn(page, "In progress")).toEqual(["Beta"]);
});

test("reorders cards within a column with the mouse", async ({ browser }) => {
  const team = await createTeamBoard({ cards: ["One", "Two", "Three"] });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  await dragTo(page, cardIn(page, "To do", "Three"), cardIn(page, "To do", "One"), -20);
  await expect.poll(() => titlesIn(page, "To do")).toEqual(["Three", "One", "Two"]);
  await reloadBoard(page);
  expect(await titlesIn(page, "To do")).toEqual(["Three", "One", "Two"]);
});

test("moves a card with the keyboard only", async ({ browser }) => {
  const team = await createTeamBoard({
    cards: ["Keyboard card", "Other card"],
  });
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  const card = cardIn(page, "To do", "Keyboard card");
  await card.focus();
  await page.keyboard.press("Space");
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
  await page.keyboard.press("Space");

  await expect.poll(() => cardColumnName(team.board.id, "Keyboard card")).toBe("In progress");
  await expect(cardIn(page, "In progress", "Keyboard card")).toBeVisible();

  // Enter opens the card; the dialog offers a keyboard-friendly "Move to" control too.
  await cardIn(page, "In progress", "Keyboard card").focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Move to").selectOption({ label: "Done" });
  await expect.poll(() => cardColumnName(team.board.id, "Keyboard card")).toBe("Done");
});

test("reorders columns by dragging their headers", async ({ browser }) => {
  const team = await createTeamBoard();
  const page = await pageFor(browser, team.owner);
  await openBoard(page, team.url);

  const done = column(page, "Done").getByRole("heading", { name: /Done/ });
  await dragTo(page, done, column(page, "To do").getByRole("heading", { name: /To do/ }));
  const order = () => page.getByTestId("column").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")));
  await expect.poll(order).toEqual(["Done", "To do", "In progress"]);
  await reloadBoard(page);
  expect(await order()).toEqual(["Done", "To do", "In progress"]);
});
