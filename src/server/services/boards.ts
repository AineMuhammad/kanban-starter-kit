import { asc, eq, sql } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import type { BoardSnapshot } from "@/lib/board/types";
import type { LabelColor } from "@/lib/board/labels";
import { createBoardSchema, renameBoardSchema } from "@/lib/validation";
import { requireBoard, requireWorkspace } from "../access";
import { latestEventId, loadCardSummaries, loadColumns, loadLabels, loadMembers, publish } from "../board-data";
import { db } from "../db";
import { boards, columns, labels } from "../db/schema";

const DEFAULT_COLUMNS = ["To do", "In progress", "Done"];
const DEFAULT_LABELS: { name: string; color: LabelColor }[] = [
  { name: "Bug", color: "red" },
  { name: "Feature", color: "blue" },
  { name: "Improvement", color: "green" },
  { name: "Design", color: "purple" },
];

export async function listBoards(userId: string, workspaceId: string) {
  await requireWorkspace(db, userId, workspaceId, "board:view");
  const rows = await db
    .select({
      id: boards.id,
      name: boards.name,
      cardCount: sql<number>`(select count(*) from "cards" where "cards"."board_id" = "boards"."id")`.mapWith(Number),
      columnCount: sql<number>`(select count(*) from "columns" where "columns"."board_id" = "boards"."id")`.mapWith(
        Number,
      ),
    })
    .from(boards)
    .where(eq(boards.workspaceId, workspaceId))
    .orderBy(asc(boards.createdAt));
  return rows;
}

export async function createBoard(userId: string, input: unknown) {
  const { workspaceId, name } = createBoardSchema.parse(input);
  return db.transaction(async (tx) => {
    await requireWorkspace(tx, userId, workspaceId, "board:create");
    const [board] = await tx.insert(boards).values({ workspaceId, name, createdById: userId }).returning();
    const keys = generateNKeysBetween(null, null, DEFAULT_COLUMNS.length);
    await tx.insert(columns).values(
      DEFAULT_COLUMNS.map((columnName, i) => ({
        boardId: board.id,
        name: columnName,
        position: keys[i],
      })),
    );
    await tx.insert(labels).values(DEFAULT_LABELS.map((label) => ({ ...label, boardId: board.id })));
    return board;
  });
}

export async function renameBoard(userId: string, input: unknown) {
  const { boardId, name } = renameBoardSchema.parse(input);
  return db.transaction(async (tx) => {
    await requireBoard(tx, userId, boardId, "board:update", { lock: true });
    const [board] = await tx
      .update(boards)
      .set({ name, updatedAt: new Date() })
      .where(eq(boards.id, boardId))
      .returning();
    const dto = {
      id: board.id,
      name: board.name,
      workspaceId: board.workspaceId,
    };
    await publish(tx, boardId, userId, [{ type: "board.updated", board: dto }]);
    return dto;
  });
}

/** Events cascade with the board; open streams notice on their next access check. */
export async function deleteBoard(userId: string, boardId: string) {
  await db.transaction(async (tx) => {
    await requireBoard(tx, userId, boardId, "board:delete", { lock: true });
    await tx.delete(boards).where(eq(boards.id, boardId));
  });
}

/**
 * Everything the board screen needs. Read in one repeatable-read snapshot so the
 * cursor matches the data exactly and the live stream resumes without gaps.
 */
export async function getBoardSnapshot(userId: string, boardId: string): Promise<BoardSnapshot & { role: string }> {
  return db.transaction(
    async (tx) => {
      const { board, role } = await requireBoard(tx, userId, boardId, "board:view");
      const cursor = await latestEventId(tx, boardId);
      const [columnRows, cardRows, labelRows, members] = await Promise.all([
        loadColumns(tx, boardId),
        loadCardSummaries(tx, { boardId }),
        loadLabels(tx, boardId),
        loadMembers(tx, board.workspaceId),
      ]);
      return {
        board: {
          id: board.id,
          name: board.name,
          workspaceId: board.workspaceId,
        },
        columns: columnRows,
        cards: cardRows,
        labels: labelRows,
        members,
        cursor,
        role,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
