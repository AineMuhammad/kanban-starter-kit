import { asc, count, eq, inArray, sql } from "drizzle-orm";
import type { BoardEvent, CardSummary, ColumnDTO, LabelDTO, MemberDTO } from "@/lib/board/types";
import type { Executor } from "./db";
import {
  boardEvents,
  cardAssignees,
  cardLabels,
  cards,
  checklistItems,
  columns,
  comments,
  labels,
  memberships,
  users,
} from "./db/schema";

/** Loads tile data for cards, either a whole board or specific ids. */
export async function loadCardSummaries(
  tx: Executor,
  where: { boardId: string } | { cardIds: string[] },
): Promise<CardSummary[]> {
  const filter = "boardId" in where ? eq(cards.boardId, where.boardId) : inArray(cards.id, where.cardIds);
  if ("cardIds" in where && where.cardIds.length === 0) return [];

  const rows = await tx
    .select({
      id: cards.id,
      columnId: cards.columnId,
      title: cards.title,
      position: cards.position,
      dueDate: cards.dueDate,
      description: cards.description,
      version: cards.version,
    })
    .from(cards)
    .where(filter);
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);

  const [assigneeRows, labelRows, checklistRows, commentRows] = await Promise.all([
    tx.select().from(cardAssignees).where(inArray(cardAssignees.cardId, ids)),
    tx.select().from(cardLabels).where(inArray(cardLabels.cardId, ids)),
    tx
      .select({
        cardId: checklistItems.cardId,
        total: count(),
        done: sql<number>`count(*) filter (where ${checklistItems.done})`.mapWith(Number),
      })
      .from(checklistItems)
      .where(inArray(checklistItems.cardId, ids))
      .groupBy(checklistItems.cardId),
    tx
      .select({ cardId: comments.cardId, total: count() })
      .from(comments)
      .where(inArray(comments.cardId, ids))
      .groupBy(comments.cardId),
  ]);

  const group = <T extends { cardId: string }>(list: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of list) map.set(item.cardId, [...(map.get(item.cardId) ?? []), item]);
    return map;
  };
  const assignees = group(assigneeRows);
  const cardLabelMap = group(labelRows);
  const checklist = new Map(checklistRows.map((row) => [row.cardId, row]));
  const commentCounts = new Map(commentRows.map((row) => [row.cardId, row.total]));

  return rows.map((row) => ({
    id: row.id,
    columnId: row.columnId,
    title: row.title,
    position: row.position,
    dueDate: row.dueDate,
    hasDescription: row.description.trim().length > 0,
    assigneeIds: (assignees.get(row.id) ?? []).map((a) => a.userId).sort(),
    labelIds: (cardLabelMap.get(row.id) ?? []).map((l) => l.labelId).sort(),
    checklist: {
      done: checklist.get(row.id)?.done ?? 0,
      total: checklist.get(row.id)?.total ?? 0,
    },
    commentCount: commentCounts.get(row.id) ?? 0,
    version: row.version,
  }));
}

export async function loadCardSummary(tx: Executor, cardId: string): Promise<CardSummary> {
  const [summary] = await loadCardSummaries(tx, { cardIds: [cardId] });
  return summary;
}

export async function loadColumns(tx: Executor, boardId: string): Promise<ColumnDTO[]> {
  return tx
    .select({
      id: columns.id,
      name: columns.name,
      position: columns.position,
      version: columns.version,
    })
    .from(columns)
    .where(eq(columns.boardId, boardId))
    .orderBy(asc(columns.position));
}

export async function loadLabels(tx: Executor, boardId: string): Promise<LabelDTO[]> {
  return tx
    .select({ id: labels.id, name: labels.name, color: labels.color })
    .from(labels)
    .where(eq(labels.boardId, boardId))
    .orderBy(asc(labels.createdAt), asc(labels.id));
}

export async function loadMembers(tx: Executor, workspaceId: string): Promise<MemberDTO[]> {
  return tx
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      image: users.image,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.workspaceId, workspaceId))
    .orderBy(asc(users.name), asc(users.email));
}

/** Must be called inside a transaction that holds the board lock (see access.ts). */
export async function publish(tx: Executor, boardId: string, actorId: string | null, events: BoardEvent[]) {
  if (events.length === 0) return;
  await tx.insert(boardEvents).values(
    events.map((event) => ({
      boardId,
      actorId,
      type: event.type,
      payload: event,
    })),
  );
}

export async function latestEventId(tx: Executor, boardId: string): Promise<number> {
  const [row] = await tx
    .select({
      id: sql<number>`coalesce(max(${boardEvents.id}), 0)`.mapWith(Number),
    })
    .from(boardEvents)
    .where(eq(boardEvents.boardId, boardId));
  return row?.id ?? 0;
}

export async function siblingCards(tx: Executor, columnId: string, excludeId?: string) {
  const rows = await tx
    .select({ id: cards.id, position: cards.position })
    .from(cards)
    .where(eq(cards.columnId, columnId))
    .orderBy(asc(cards.position));
  return excludeId ? rows.filter((row) => row.id !== excludeId) : rows;
}

export async function siblingColumns(tx: Executor, boardId: string, excludeId?: string) {
  const rows = await tx
    .select({ id: columns.id, position: columns.position })
    .from(columns)
    .where(eq(columns.boardId, boardId))
    .orderBy(asc(columns.position));
  return excludeId ? rows.filter((row) => row.id !== excludeId) : rows;
}
