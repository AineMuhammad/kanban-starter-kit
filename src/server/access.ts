import { and, eq } from "drizzle-orm";
import { can, type Permission, type Role } from "@/lib/permissions";
import type { Executor } from "./db";
import { boards, cards, memberships } from "./db/schema";
import { forbidden, notFound } from "./errors";

export async function getRole(tx: Executor, workspaceId: string, userId: string): Promise<Role | null> {
  const [row] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, userId)));
  return row?.role ?? null;
}

/**
 * Non-members get NOT_FOUND rather than FORBIDDEN so ids can't be probed;
 * members without the permission get FORBIDDEN.
 */
function assertPermission(role: Role | null, permission: Permission, what: string): asserts role is Role {
  if (!role) throw notFound(what);
  if (!can(role, permission)) throw forbidden();
}

export async function requireWorkspace(tx: Executor, userId: string, workspaceId: string, permission: Permission) {
  const role = await getRole(tx, workspaceId, userId);
  assertPermission(role, permission, "Workspace");
  return role;
}

type BoardOptions = {
  /**
   * Take a row lock on the board for the rest of the transaction. Every write
   * that publishes board events does this, which serialises writes per board:
   * fractional keys are computed against committed neighbours, and event ids
   * are assigned in commit order, so live clients never skip an event.
   */
  lock?: boolean;
};

export async function requireBoard(
  tx: Executor,
  userId: string,
  boardId: string,
  permission: Permission,
  { lock = false }: BoardOptions = {},
) {
  const query = tx.select().from(boards).where(eq(boards.id, boardId));
  const [board] = lock ? await query.for("update") : await query;
  if (!board) throw notFound("Board");
  const role = await getRole(tx, board.workspaceId, userId);
  assertPermission(role, permission, "Board");
  return { board, role };
}

export async function requireCard(
  tx: Executor,
  userId: string,
  cardId: string,
  permission: Permission,
  options: BoardOptions = {},
) {
  const [ref] = await tx.select({ boardId: cards.boardId }).from(cards).where(eq(cards.id, cardId));
  if (!ref) throw notFound("Card");
  const access = await requireBoard(tx, userId, ref.boardId, permission, options);
  // Re-read after the lock so we act on the latest committed state.
  const [card] = await tx.select().from(cards).where(eq(cards.id, cardId));
  if (!card) throw notFound("Card");
  return { ...access, card };
}
