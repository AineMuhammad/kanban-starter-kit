import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { CardDetail, CardSummary } from "@/lib/board/types";
import { placeAmong } from "@/lib/ordering";
import {
  createCardSchema,
  moveCardSchema,
  setCardLabelsSchema,
  setCardMembersSchema,
  updateCardSchema,
} from "@/lib/validation";
import { logActivity } from "../activity";
import { requireBoard, requireCard } from "../access";
import { loadCardSummary, publish, siblingCards } from "../board-data";
import { db, type Executor } from "../db";
import {
  cardActivities,
  cardAssignees,
  cardLabels,
  cards,
  checklistItems,
  columns,
  comments,
  labels,
  memberships,
  users,
} from "../db/schema";
import { invalid, notFound } from "../errors";

/** Bumps the card's version and returns the fresh summary to broadcast. */
export async function touchCard(tx: Executor, cardId: string): Promise<CardSummary> {
  await tx
    .update(cards)
    .set({ version: sql`${cards.version} + 1`, updatedAt: new Date() })
    .where(eq(cards.id, cardId));
  return loadCardSummary(tx, cardId);
}

async function columnInBoard(tx: Executor, columnId: string, boardId: string) {
  const [column] = await tx
    .select()
    .from(columns)
    .where(and(eq(columns.id, columnId), eq(columns.boardId, boardId)));
  if (!column) throw notFound("Column");
  return column;
}

export async function createCard(userId: string, input: unknown) {
  const { id: requestedId, columnId, title } = createCardSchema.parse(input);
  return db.transaction(async (tx) => {
    const [ref] = await tx.select({ boardId: columns.boardId }).from(columns).where(eq(columns.id, columnId));
    if (!ref) throw notFound("Column");
    await requireBoard(tx, userId, ref.boardId, "board:edit-content", {
      lock: true,
    });
    const column = await columnInBoard(tx, columnId, ref.boardId);

    const id = requestedId ?? crypto.randomUUID();
    const { position, rebalanced } = placeAmong(await siblingCards(tx, columnId), { beforeId: null }, id);
    const shifted = await writeRebalanced(tx, rebalanced);
    await tx.insert(cards).values({
      id,
      boardId: ref.boardId,
      columnId,
      title,
      position,
      createdById: userId,
    });
    await logActivity(tx, id, userId, "card.created", { column: column.name });
    const card = await loadCardSummary(tx, id);
    await publish(
      tx,
      ref.boardId,
      userId,
      [card, ...shifted].map((c) => ({
        type: "card.upserted" as const,
        card: c,
      })),
    );
    return card;
  });
}

async function writeRebalanced(tx: Executor, rebalanced: { id: string; position: string }[] | undefined) {
  const summaries: CardSummary[] = [];
  for (const item of rebalanced ?? []) {
    await tx.update(cards).set({ position: item.position }).where(eq(cards.id, item.id));
    summaries.push(await touchCard(tx, item.id));
  }
  return summaries;
}

/**
 * Moves a card next to its intended neighbours. Runs under the board lock, so
 * two people dropping cards into the same gap get distinct keys, one after the
 * other, instead of colliding.
 */
export async function moveCard(userId: string, input: unknown) {
  const { cardId, toColumnId, placement } = moveCardSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    const target = await columnInBoard(tx, toColumnId, card.boardId);

    const siblings = await siblingCards(tx, toColumnId, cardId);
    const { position, rebalanced } = placeAmong(siblings, placement, cardId);
    const shifted = await writeRebalanced(tx, rebalanced);
    await tx.update(cards).set({ columnId: toColumnId, position }).where(eq(cards.id, cardId));

    if (card.columnId !== toColumnId) {
      const [source] = await tx.select({ name: columns.name }).from(columns).where(eq(columns.id, card.columnId));
      await logActivity(tx, cardId, userId, "card.moved", {
        from: source?.name ?? "another list",
        to: target.name,
      });
    }
    const moved = await touchCard(tx, cardId);
    await publish(
      tx,
      card.boardId,
      userId,
      [moved, ...shifted].map((c) => ({
        type: "card.upserted" as const,
        card: c,
      })),
    );
    return moved;
  });
}

export async function updateCard(userId: string, input: unknown) {
  const { cardId, title, description, dueDate } = updateCardSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    const patch: Partial<typeof cards.$inferInsert> = {};

    if (title !== undefined && title !== card.title) {
      patch.title = title;
      await logActivity(tx, cardId, userId, "card.renamed", {
        from: card.title,
        to: title,
      });
    }
    if (description !== undefined && description !== card.description) {
      patch.description = description;
      await logActivity(tx, cardId, userId, "card.description_updated", {});
    }
    if (dueDate !== undefined && dueDate !== card.dueDate) {
      patch.dueDate = dueDate;
      await logActivity(tx, cardId, userId, "card.due_changed", {
        from: card.dueDate,
        to: dueDate,
      });
    }
    if (Object.keys(patch).length === 0) return loadCardSummary(tx, cardId);

    await tx.update(cards).set(patch).where(eq(cards.id, cardId));
    const summary = await touchCard(tx, cardId);
    await publish(tx, card.boardId, userId, [{ type: "card.upserted", card: summary }]);
    return summary;
  });
}

export async function deleteCard(userId: string, cardId: string) {
  await db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    await tx.delete(cards).where(eq(cards.id, cardId));
    await publish(tx, card.boardId, userId, [{ type: "card.deleted", cardId }]);
  });
}

const displayName = (user: { name: string | null; email: string }) => user.name ?? user.email;

export async function setCardAssignees(userId: string, input: unknown) {
  const { cardId, userIds } = setCardMembersSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card, board } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    const wanted = [...new Set(userIds)];
    const eligible = wanted.length
      ? await tx
          .select({ id: users.id, name: users.name, email: users.email })
          .from(memberships)
          .innerJoin(users, eq(users.id, memberships.userId))
          .where(and(eq(memberships.workspaceId, board.workspaceId), inArray(memberships.userId, wanted)))
      : [];
    if (eligible.length !== wanted.length) throw invalid("Assignees must be members of this workspace.");

    const current = await tx
      .select({ id: users.id, name: users.name, email: users.email })
      .from(cardAssignees)
      .innerJoin(users, eq(users.id, cardAssignees.userId))
      .where(eq(cardAssignees.cardId, cardId));
    const added = eligible.filter((u) => !current.some((c) => c.id === u.id));
    const removed = current.filter((c) => !wanted.includes(c.id));
    if (added.length === 0 && removed.length === 0) return loadCardSummary(tx, cardId);

    await tx.delete(cardAssignees).where(eq(cardAssignees.cardId, cardId));
    if (wanted.length) await tx.insert(cardAssignees).values(wanted.map((id) => ({ cardId, userId: id })));
    await logActivity(tx, cardId, userId, "card.assignees_changed", {
      added: added.map(displayName),
      removed: removed.map(displayName),
    });
    const summary = await touchCard(tx, cardId);
    await publish(tx, card.boardId, userId, [{ type: "card.upserted", card: summary }]);
    return summary;
  });
}

export async function setCardLabels(userId: string, input: unknown) {
  const { cardId, labelIds } = setCardLabelsSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    const wanted = [...new Set(labelIds)];
    const boardLabels = await tx.select().from(labels).where(eq(labels.boardId, card.boardId));
    if (!wanted.every((id) => boardLabels.some((label) => label.id === id))) {
      throw invalid("Labels must belong to this board.");
    }
    const currentIds = (await tx.select().from(cardLabels).where(eq(cardLabels.cardId, cardId))).map((r) => r.labelId);
    const nameOf = (id: string) => boardLabels.find((label) => label.id === id)!.name;
    const added = wanted.filter((id) => !currentIds.includes(id)).map(nameOf);
    const removed = currentIds.filter((id) => !wanted.includes(id)).map(nameOf);
    if (added.length === 0 && removed.length === 0) return loadCardSummary(tx, cardId);

    await tx.delete(cardLabels).where(eq(cardLabels.cardId, cardId));
    if (wanted.length) await tx.insert(cardLabels).values(wanted.map((labelId) => ({ cardId, labelId })));
    await logActivity(tx, cardId, userId, "card.labels_changed", {
      added,
      removed,
    });
    const summary = await touchCard(tx, cardId);
    await publish(tx, card.boardId, userId, [{ type: "card.upserted", card: summary }]);
    return summary;
  });
}

const person = (row: { id: string | null; name: string | null; email: string | null; image: string | null }) =>
  row.id ? { id: row.id, name: row.name, email: row.email ?? "", image: row.image } : null;

export async function getCardDetail(userId: string, cardId: string): Promise<CardDetail> {
  const { card } = await requireCard(db, userId, cardId, "board:view");
  const [summary, checklist, commentRows, activityRows, creator] = await Promise.all([
    loadCardSummary(db, cardId),
    db
      .select({
        id: checklistItems.id,
        text: checklistItems.text,
        done: checklistItems.done,
        position: checklistItems.position,
      })
      .from(checklistItems)
      .where(eq(checklistItems.cardId, cardId))
      .orderBy(asc(checklistItems.position)),
    db
      .select({
        id: comments.id,
        body: comments.body,
        createdAt: comments.createdAt,
        updatedAt: comments.updatedAt,
        authorId: users.id,
        authorName: users.name,
        authorEmail: users.email,
        authorImage: users.image,
      })
      .from(comments)
      .leftJoin(users, eq(users.id, comments.authorId))
      .where(eq(comments.cardId, cardId))
      .orderBy(desc(comments.createdAt)),
    db
      .select({
        id: cardActivities.id,
        type: cardActivities.type,
        data: cardActivities.data,
        createdAt: cardActivities.createdAt,
        actorId: users.id,
        actorName: users.name,
        actorEmail: users.email,
        actorImage: users.image,
      })
      .from(cardActivities)
      .leftJoin(users, eq(users.id, cardActivities.actorId))
      .where(eq(cardActivities.cardId, cardId))
      .orderBy(desc(cardActivities.createdAt))
      .limit(100),
    card.createdById
      ? db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, card.createdById))
      : Promise.resolve([]),
  ]);

  return {
    card: {
      ...summary,
      description: card.description,
      createdAt: card.createdAt.toISOString(),
      createdBy: creator[0] ? displayName(creator[0]) : null,
    },
    checklist,
    comments: commentRows.map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      author: person({
        id: row.authorId,
        name: row.authorName,
        email: row.authorEmail,
        image: row.authorImage,
      }),
    })),
    activity: activityRows.map((row) => ({
      id: row.id,
      type: row.type,
      data: row.data,
      createdAt: row.createdAt.toISOString(),
      actor: person({
        id: row.actorId,
        name: row.actorName,
        email: row.actorEmail,
        image: row.actorImage,
      }),
    })),
  };
}
