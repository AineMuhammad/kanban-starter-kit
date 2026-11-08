import { desc, eq } from "drizzle-orm";
import { keyBetween } from "@/lib/ordering";
import { can } from "@/lib/permissions";
import {
  addChecklistItemSchema,
  addCommentSchema,
  editCommentSchema,
  labelSchema,
  updateChecklistItemSchema,
  updateLabelSchema,
} from "@/lib/validation";
import { logActivity } from "../activity";
import { requireBoard, requireCard } from "../access";
import { publish } from "../board-data";
import { db, type Executor } from "../db";
import { checklistItems, comments, labels } from "../db/schema";
import { forbidden, notFound } from "../errors";
import { touchCard } from "./cards";

/** Changes to checklist and comments re-broadcast the card so tile counters update live. */
async function broadcastCard(tx: Executor, boardId: string, cardId: string, actorId: string) {
  const card = await touchCard(tx, cardId);
  await publish(tx, boardId, actorId, [{ type: "card.upserted", card }]);
}

// ───────────────────────── Checklist ─────────────────────────

export async function addChecklistItem(userId: string, input: unknown) {
  const { cardId, text } = addChecklistItemSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "board:edit-content", { lock: true });
    const [last] = await tx
      .select({ position: checklistItems.position })
      .from(checklistItems)
      .where(eq(checklistItems.cardId, cardId))
      .orderBy(desc(checklistItems.position))
      .limit(1);
    const [item] = await tx
      .insert(checklistItems)
      .values({
        cardId,
        text,
        position: keyBetween(last?.position ?? null, null),
      })
      .returning({
        id: checklistItems.id,
        text: checklistItems.text,
        done: checklistItems.done,
        position: checklistItems.position,
      });
    await logActivity(tx, cardId, userId, "checklist.added", { text });
    await broadcastCard(tx, card.boardId, cardId, userId);
    return item;
  });
}

async function requireChecklistItem(tx: Executor, userId: string, itemId: string) {
  const [item] = await tx.select().from(checklistItems).where(eq(checklistItems.id, itemId));
  if (!item) throw notFound("Checklist item");
  const { card } = await requireCard(tx, userId, item.cardId, "board:edit-content", { lock: true });
  return { item, card };
}

export async function updateChecklistItem(userId: string, input: unknown) {
  const { itemId, text, done } = updateChecklistItemSchema.parse(input);
  return db.transaction(async (tx) => {
    const { item, card } = await requireChecklistItem(tx, userId, itemId);
    const [updated] = await tx
      .update(checklistItems)
      .set({ text: text ?? item.text, done: done ?? item.done })
      .where(eq(checklistItems.id, itemId))
      .returning({
        id: checklistItems.id,
        text: checklistItems.text,
        done: checklistItems.done,
        position: checklistItems.position,
      });
    if (done !== undefined && done !== item.done) {
      await logActivity(tx, card.id, userId, done ? "checklist.completed" : "checklist.reopened", {
        text: updated.text,
      });
    }
    await broadcastCard(tx, card.boardId, card.id, userId);
    return updated;
  });
}

export async function deleteChecklistItem(userId: string, itemId: string) {
  await db.transaction(async (tx) => {
    const { item, card } = await requireChecklistItem(tx, userId, itemId);
    await tx.delete(checklistItems).where(eq(checklistItems.id, itemId));
    await logActivity(tx, card.id, userId, "checklist.removed", {
      text: item.text,
    });
    await broadcastCard(tx, card.boardId, card.id, userId);
  });
}

// ───────────────────────── Comments ─────────────────────────

export async function addComment(userId: string, input: unknown) {
  const { cardId, body } = addCommentSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireCard(tx, userId, cardId, "comment:create", {
      lock: true,
    });
    const [comment] = await tx.insert(comments).values({ cardId, authorId: userId, body }).returning();
    await logActivity(tx, cardId, userId, "comment.added", {
      excerpt: body.slice(0, 120),
    });
    await broadcastCard(tx, card.boardId, cardId, userId);
    return comment;
  });
}

/** Authors manage their own comments; owners can moderate anyone's. */
async function requireOwnComment(tx: Executor, userId: string, commentId: string) {
  const [comment] = await tx.select().from(comments).where(eq(comments.id, commentId));
  if (!comment) throw notFound("Comment");
  const { card, role } = await requireCard(tx, userId, comment.cardId, "board:view", { lock: true });
  const isAuthor = comment.authorId === userId && can(role, "comment:create");
  if (!isAuthor && !can(role, "comment:moderate")) throw forbidden();
  return { comment, card };
}

export async function editComment(userId: string, input: unknown) {
  const { commentId, body } = editCommentSchema.parse(input);
  return db.transaction(async (tx) => {
    const { card } = await requireOwnComment(tx, userId, commentId);
    const [comment] = await tx
      .update(comments)
      .set({ body, updatedAt: new Date() })
      .where(eq(comments.id, commentId))
      .returning();
    await broadcastCard(tx, card.boardId, card.id, userId);
    return comment;
  });
}

export async function deleteComment(userId: string, commentId: string) {
  await db.transaction(async (tx) => {
    const { card } = await requireOwnComment(tx, userId, commentId);
    await tx.delete(comments).where(eq(comments.id, commentId));
    await broadcastCard(tx, card.boardId, card.id, userId);
  });
}

// ───────────────────────── Labels ─────────────────────────

export async function createLabel(userId: string, input: unknown) {
  const { boardId, name, color } = labelSchema.parse(input);
  return db.transaction(async (tx) => {
    await requireBoard(tx, userId, boardId, "board:edit-content", {
      lock: true,
    });
    const [row] = await tx.insert(labels).values({ boardId, name, color }).returning();
    const label = { id: row.id, name: row.name, color: row.color };
    await publish(tx, boardId, userId, [{ type: "label.upserted", label }]);
    return label;
  });
}

async function requireLabel(tx: Executor, userId: string, labelId: string) {
  const [label] = await tx.select().from(labels).where(eq(labels.id, labelId));
  if (!label) throw notFound("Label");
  await requireBoard(tx, userId, label.boardId, "board:edit-content", {
    lock: true,
  });
  return label;
}

export async function updateLabel(userId: string, input: unknown) {
  const { labelId, name, color } = updateLabelSchema.parse(input);
  return db.transaction(async (tx) => {
    const current = await requireLabel(tx, userId, labelId);
    const [row] = await tx.update(labels).set({ name, color }).where(eq(labels.id, labelId)).returning();
    const label = { id: row.id, name: row.name, color: row.color };
    await publish(tx, current.boardId, userId, [{ type: "label.upserted", label }]);
    return label;
  });
}

export async function deleteLabel(userId: string, labelId: string) {
  await db.transaction(async (tx) => {
    const current = await requireLabel(tx, userId, labelId);
    await tx.delete(labels).where(eq(labels.id, labelId));
    await publish(tx, current.boardId, userId, [{ type: "label.deleted", labelId }]);
  });
}
