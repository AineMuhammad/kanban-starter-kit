import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Role } from "@/lib/permissions";
import { slugify } from "@/lib/slug";
import { createWorkspaceSchema, removeMemberSchema, changeRoleSchema, renameWorkspaceSchema } from "@/lib/validation";
import { requireWorkspace, getRole } from "../access";
import { loadCardSummaries, loadMembers, publish } from "../board-data";
import { db, type Executor } from "../db";
import { boards, cardAssignees, cards, memberships, workspaces } from "../db/schema";
import { conflict, forbidden, notFound } from "../errors";

export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  role: Role;
};

export async function listWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  return db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(workspaces.name));
}

export async function getWorkspaceBySlug(userId: string, slug: string): Promise<WorkspaceSummary> {
  const [row] = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      role: memberships.role,
    })
    .from(workspaces)
    .innerJoin(memberships, and(eq(memberships.workspaceId, workspaces.id), eq(memberships.userId, userId)))
    .where(eq(workspaces.slug, slug));
  if (!row) throw notFound("Workspace");
  return row;
}

async function uniqueSlug(tx: Executor, name: string): Promise<string> {
  const base = slugify(name);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    const [taken] = await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.slug, candidate));
    if (!taken) return candidate;
  }
  throw conflict("Could not generate a unique workspace URL. Try a different name.");
}

export async function createWorkspace(userId: string, input: unknown) {
  const { name } = createWorkspaceSchema.parse(input);
  return db.transaction(async (tx) => {
    const slug = await uniqueSlug(tx, name);
    const [workspace] = await tx.insert(workspaces).values({ name, slug }).returning();
    await tx.insert(memberships).values({ workspaceId: workspace.id, userId, role: "owner" });
    return workspace;
  });
}

export async function renameWorkspace(userId: string, input: unknown) {
  const { workspaceId, name } = renameWorkspaceSchema.parse(input);
  await requireWorkspace(db, userId, workspaceId, "workspace:update");
  const [workspace] = await db.update(workspaces).set({ name }).where(eq(workspaces.id, workspaceId)).returning();
  return workspace;
}

export async function deleteWorkspace(userId: string, workspaceId: string) {
  await db.transaction(async (tx) => {
    await requireWorkspace(tx, userId, workspaceId, "workspace:delete");
    await lockWorkspaceBoards(tx, workspaceId);
    await tx.delete(workspaces).where(eq(workspaces.id, workspaceId));
  });
}

export async function listMembers(userId: string, workspaceId: string) {
  await requireWorkspace(db, userId, workspaceId, "workspace:view");
  const members = await loadMembers(db, workspaceId);
  const joined = await db
    .select({ userId: memberships.userId, createdAt: memberships.createdAt })
    .from(memberships)
    .where(eq(memberships.workspaceId, workspaceId));
  const joinedAt = new Map(joined.map((row) => [row.userId, row.createdAt]));
  return members.map((member) => ({
    ...member,
    joinedAt: joinedAt.get(member.id)!.toISOString(),
  }));
}

/** Locks every board in id order (deadlock-free) so member events can be published to each. */
async function lockWorkspaceBoards(tx: Executor, workspaceId: string) {
  return tx
    .select({ id: boards.id })
    .from(boards)
    .where(eq(boards.workspaceId, workspaceId))
    .orderBy(asc(boards.id))
    .for("update");
}

/** Pushes the new member list (and any cards that lost an assignee) to every open board. */
export async function broadcastMembers(tx: Executor, workspaceId: string, actorId: string, removedUserId?: string) {
  const boardRows = await lockWorkspaceBoards(tx, workspaceId);
  if (boardRows.length === 0) return;
  const boardIds = boardRows.map((board) => board.id);

  let affected: { id: string; boardId: string }[] = [];
  if (removedUserId) {
    affected = await tx
      .select({ id: cards.id, boardId: cards.boardId })
      .from(cards)
      .innerJoin(cardAssignees, and(eq(cardAssignees.cardId, cards.id), eq(cardAssignees.userId, removedUserId)))
      .where(inArray(cards.boardId, boardIds));
    if (affected.length > 0) {
      const ids = affected.map((card) => card.id);
      await tx
        .delete(cardAssignees)
        .where(and(eq(cardAssignees.userId, removedUserId), inArray(cardAssignees.cardId, ids)));
      await tx
        .update(cards)
        .set({ version: sql`${cards.version} + 1` })
        .where(inArray(cards.id, ids));
    }
  }

  const members = await loadMembers(tx, workspaceId);
  const summaries = await loadCardSummaries(tx, {
    cardIds: affected.map((card) => card.id),
  });
  for (const boardId of boardIds) {
    await publish(tx, boardId, actorId, [
      { type: "members.changed", members },
      ...summaries
        .filter((card) => affected.some((a) => a.id === card.id && a.boardId === boardId))
        .map((card) => ({ type: "card.upserted" as const, card })),
    ]);
  }
}

async function ownerCount(tx: Executor, workspaceId: string) {
  const [row] = await tx
    .select({ total: count() })
    .from(memberships)
    .where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.role, "owner")));
  return row.total;
}

export async function changeMemberRole(userId: string, input: unknown) {
  const { workspaceId, userId: targetId, role } = changeRoleSchema.parse(input);
  await db.transaction(async (tx) => {
    await requireWorkspace(tx, userId, workspaceId, "members:manage");
    const current = await getRole(tx, workspaceId, targetId);
    if (!current) throw notFound("Member");
    if (current === role) return;
    if (current === "owner" && (await ownerCount(tx, workspaceId)) <= 1) {
      throw conflict("A workspace needs at least one owner. Promote someone else first.");
    }
    await tx
      .update(memberships)
      .set({ role })
      .where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, targetId)));
    await broadcastMembers(tx, workspaceId, userId);
  });
}

/** Owners can remove anyone; everyone else can only remove themselves (leave). */
export async function removeMember(userId: string, input: unknown) {
  const { workspaceId, userId: targetId } = removeMemberSchema.parse(input);
  await db.transaction(async (tx) => {
    const actorRole = await requireWorkspace(tx, userId, workspaceId, "workspace:view");
    if (targetId !== userId && actorRole !== "owner") throw forbidden();
    const targetRole = await getRole(tx, workspaceId, targetId);
    if (!targetRole) throw notFound("Member");
    if (targetRole === "owner" && (await ownerCount(tx, workspaceId)) <= 1) {
      throw conflict("A workspace needs at least one owner. Promote someone else first.");
    }
    await tx.delete(memberships).where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, targetId)));
    await broadcastMembers(tx, workspaceId, userId, targetId);
  });
}

export async function firstWorkspaceSlug(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ slug: workspaces.slug })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(memberships.userId, userId))
    .orderBy(desc(memberships.createdAt))
    .limit(1);
  return row?.slug ?? null;
}
