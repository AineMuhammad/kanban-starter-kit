import { eq, sql } from "drizzle-orm";
import { placeAmong, type Positioned } from "@/lib/ordering";
import type { ColumnDTO } from "@/lib/board/types";
import { createColumnSchema, moveColumnSchema, renameColumnSchema } from "@/lib/validation";
import { requireBoard } from "../access";
import { publish, siblingColumns } from "../board-data";
import { db, type Executor } from "../db";
import { columns } from "../db/schema";
import { notFound } from "../errors";

const toDTO = (row: typeof columns.$inferSelect): ColumnDTO => ({
  id: row.id,
  name: row.name,
  position: row.position,
  version: row.version,
});

async function requireColumn(tx: Executor, userId: string, columnId: string) {
  const [ref] = await tx.select({ boardId: columns.boardId }).from(columns).where(eq(columns.id, columnId));
  if (!ref) throw notFound("Column");
  await requireBoard(tx, userId, ref.boardId, "board:edit-content", {
    lock: true,
  });
  const [column] = await tx.select().from(columns).where(eq(columns.id, columnId));
  if (!column) throw notFound("Column");
  return column;
}

async function writeRebalanced(tx: Executor, rebalanced: Positioned[] | undefined) {
  const updated: ColumnDTO[] = [];
  for (const item of rebalanced ?? []) {
    const [row] = await tx
      .update(columns)
      .set({ position: item.position, version: sql`${columns.version} + 1` })
      .where(eq(columns.id, item.id))
      .returning();
    updated.push(toDTO(row));
  }
  return updated;
}

export async function createColumn(userId: string, input: unknown) {
  const { id: requestedId, boardId, name } = createColumnSchema.parse(input);
  return db.transaction(async (tx) => {
    await requireBoard(tx, userId, boardId, "board:edit-content", {
      lock: true,
    });
    const id = requestedId ?? crypto.randomUUID();
    const { position, rebalanced } = placeAmong(await siblingColumns(tx, boardId), { beforeId: null }, id);
    const moved = await writeRebalanced(tx, rebalanced);
    const [row] = await tx.insert(columns).values({ id, boardId, name, position }).returning();
    const column = toDTO(row);
    await publish(
      tx,
      boardId,
      userId,
      [column, ...moved].map((c) => ({
        type: "column.upserted" as const,
        column: c,
      })),
    );
    return column;
  });
}

export async function renameColumn(userId: string, input: unknown) {
  const { columnId, name } = renameColumnSchema.parse(input);
  return db.transaction(async (tx) => {
    const current = await requireColumn(tx, userId, columnId);
    const [row] = await tx
      .update(columns)
      .set({ name, version: sql`${columns.version} + 1` })
      .where(eq(columns.id, columnId))
      .returning();
    const column = toDTO(row);
    await publish(tx, current.boardId, userId, [{ type: "column.upserted", column }]);
    return column;
  });
}

export async function moveColumn(userId: string, input: unknown) {
  const { columnId, placement } = moveColumnSchema.parse(input);
  return db.transaction(async (tx) => {
    const current = await requireColumn(tx, userId, columnId);
    const siblings = await siblingColumns(tx, current.boardId, columnId);
    const { position, rebalanced } = placeAmong(siblings, placement, columnId);
    const moved = await writeRebalanced(tx, rebalanced);
    const [row] = await tx
      .update(columns)
      .set({ position, version: sql`${columns.version} + 1` })
      .where(eq(columns.id, columnId))
      .returning();
    const column = toDTO(row);
    await publish(
      tx,
      current.boardId,
      userId,
      [column, ...moved].map((c) => ({
        type: "column.upserted" as const,
        column: c,
      })),
    );
    return column;
  });
}

/** Deleting a column deletes its cards (the UI confirms first). */
export async function deleteColumn(userId: string, columnId: string) {
  await db.transaction(async (tx) => {
    const current = await requireColumn(tx, userId, columnId);
    await tx.delete(columns).where(eq(columns.id, columnId));
    await publish(tx, current.boardId, userId, [{ type: "column.deleted", columnId }]);
  });
}
