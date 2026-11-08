import { asc, eq } from "drizzle-orm";
import type { Role } from "../../src/lib/permissions";
import { db } from "../../src/server/db";
import { cards, columns, memberships, users } from "../../src/server/db/schema";
import { createBoard } from "../../src/server/services/boards";
import { createCard } from "../../src/server/services/cards";
import { createWorkspace } from "../../src/server/services/workspaces";

let counter = 0;

export async function createUser(name: string) {
  counter += 1;
  const [user] = await db
    .insert(users)
    .values({
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}.${counter}@example.test`,
    })
    .returning();
  return user;
}

/** Workspace owned by `owner`, with extra members, and one board with the default columns. */
export async function createTeam(
  extra: Partial<Record<Exclude<Role, "owner">, number>> = {
    member: 1,
    viewer: 1,
  },
) {
  const owner = await createUser("Owner");
  const workspace = await createWorkspace(owner.id, { name: "Test Team" });
  const people: Record<Role, (typeof owner)[]> = {
    owner: [owner],
    member: [],
    viewer: [],
  };
  for (const role of ["member", "viewer"] as const) {
    for (let i = 0; i < (extra[role] ?? 0); i++) {
      const user = await createUser(`${role} ${i + 1}`);
      await db.insert(memberships).values({ workspaceId: workspace.id, userId: user.id, role });
      people[role].push(user);
    }
  }
  const board = await createBoard(owner.id, {
    workspaceId: workspace.id,
    name: "Roadmap",
  });
  const boardColumns = await db
    .select()
    .from(columns)
    .where(eq(columns.boardId, board.id))
    .orderBy(asc(columns.position));
  return {
    owner,
    member: people.member[0],
    viewer: people.viewer[0],
    people,
    workspace,
    board,
    columns: boardColumns,
  };
}

export async function addCards(userId: string, columnId: string, titles: string[]) {
  const created = [];
  for (const title of titles) created.push(await createCard(userId, { columnId, title }));
  return created;
}

/** Card titles in a column, in display order. */
export async function columnTitles(columnId: string) {
  const rows = await db
    .select({ title: cards.title })
    .from(cards)
    .where(eq(cards.columnId, columnId))
    .orderBy(asc(cards.position));
  return rows.map((row) => row.title);
}

export async function columnPositions(columnId: string) {
  const rows = await db
    .select({ id: cards.id, position: cards.position })
    .from(cards)
    .where(eq(cards.columnId, columnId))
    .orderBy(asc(cards.position));
  return rows;
}
