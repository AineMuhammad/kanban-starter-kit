import { createHash, randomBytes } from "node:crypto";
import { test as base, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { and, asc, eq } from "drizzle-orm";
import type { Role } from "../../src/lib/permissions";
import { db } from "../../src/server/db";
import { cards, columns, memberships, sessions, users } from "../../src/server/db/schema";
import { createBoard } from "../../src/server/services/boards";
import { createCard } from "../../src/server/services/cards";
import { createWorkspace } from "../../src/server/services/workspaces";

export type TestUser = { id: string; name: string; email: string };

const unique = () => randomBytes(4).toString("hex");

export async function createUser(name: string): Promise<TestUser> {
  const email = `${name.toLowerCase().replace(/\s+/g, ".")}.${unique()}@example.test`;
  const [user] = await db.insert(users).values({ name, email, emailVerified: new Date() }).returning();
  return { id: user.id, name, email };
}

/** Signs a browser context in by creating a database session, exactly like Auth.js does. */
export async function signIn(context: BrowserContext, user: TestUser) {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({
    sessionToken: token,
    userId: user.id,
    expires: new Date(Date.now() + 86_400_000),
  });
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: token,
      url: process.env.E2E_BASE_URL!,
    },
  ]);
}

export async function pageFor(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext();
  await signIn(context, user);
  return context.newPage();
}

/** Mints a magic-link token the same way Auth.js does, for the sign-in callback. */
export async function magicLink(email: string, callbackUrl = "/") {
  const token = randomBytes(32).toString("hex");
  const hashed = createHash("sha256").update(`${token}${process.env.AUTH_SECRET}`).digest("hex");
  const { verificationTokens } = await import("../../src/server/db/schema");
  await db.insert(verificationTokens).values({
    identifier: email,
    token: hashed,
    expires: new Date(Date.now() + 3_600_000),
  });
  const params = new URLSearchParams({
    token,
    email,
    callbackUrl: `${process.env.E2E_BASE_URL}${callbackUrl}`,
  });
  return `/api/auth/callback/nodemailer?${params}`;
}

/** A workspace with an owner, optional extra members, and a board with cards in its first column. */
export async function createTeamBoard(
  options: {
    cards?: string[];
    extra?: { name: string; role: Exclude<Role, "owner"> }[];
  } = {},
) {
  const owner = await createUser("Olivia Owner");
  const workspace = await createWorkspace(owner.id, {
    name: `Team ${unique()}`,
  });
  const extra: Record<string, TestUser> = {};
  for (const person of options.extra ?? []) {
    const user = await createUser(person.name);
    await db.insert(memberships).values({
      workspaceId: workspace.id,
      userId: user.id,
      role: person.role,
    });
    extra[person.name] = user;
  }
  const board = await createBoard(owner.id, {
    workspaceId: workspace.id,
    name: "Launch plan",
  });
  const boardColumns = await db
    .select()
    .from(columns)
    .where(eq(columns.boardId, board.id))
    .orderBy(asc(columns.position));
  for (const title of options.cards ?? []) await createCard(owner.id, { columnId: boardColumns[0].id, title });
  return {
    owner,
    extra,
    workspace,
    board,
    columns: boardColumns,
    url: `/w/${workspace.slug}/b/${board.id}`,
  };
}

export async function cardColumnName(boardId: string, title: string) {
  const [row] = await db
    .select({ name: columns.name })
    .from(cards)
    .innerJoin(columns, eq(columns.id, cards.columnId))
    .where(and(eq(cards.boardId, boardId), eq(cards.title, title)));
  return row?.name;
}

export const column = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
export const cardIn = (page: Page, columnName: string, title: string) =>
  column(page, columnName).getByRole("button", { name: title, exact: true });

/** Card titles in a column, in display order. */
export async function titlesIn(page: Page, columnName: string) {
  return column(page, columnName)
    .getByTestId("card")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")));
}

/** Waits until the board's live stream is connected, so remote changes will arrive. */
export async function waitForLive(page: Page) {
  await expect(page.getByTestId("live-status")).toHaveAttribute("data-status", "live");
}

/** Drags with real mouse events (dnd-kit needs intermediate moves to activate). */
export async function dragTo(
  page: Page,
  from: ReturnType<Page["locator"]>,
  to: ReturnType<Page["locator"]>,
  offsetY = 0,
) {
  const source = (await from.boundingBox())!;
  const target = (await to.boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(source.x + source.width / 2 + 10, source.y + source.height / 2 + 10, { steps: 5 });
  const x = target.x + target.width / 2;
  const y = target.y + Math.min(target.height / 2, 30) + offsetY;
  await page.mouse.move(x, y, { steps: 15 });
  await page.mouse.move(x, y + 2, { steps: 2 });
  await page.mouse.up();
}

export const test = base;
export { expect };

/** Opens a board and waits until it is hydrated and connected to the live stream. */
export async function openBoard(page: Page, url: string) {
  await page.goto(url);
  await waitForLive(page);
}

export async function reloadBoard(page: Page) {
  await page.reload();
  await waitForLive(page);
}
