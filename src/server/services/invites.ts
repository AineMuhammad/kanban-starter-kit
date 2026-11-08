import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { roleLabels } from "@/lib/permissions";
import { inviteSchema } from "@/lib/validation";
import { getRole, requireWorkspace } from "../access";
import { db } from "../db";
import { invites, memberships, users, workspaces } from "../db/schema";
import { appUrl } from "../env";
import { conflict, forbidden, notFound } from "../errors";
import { actionEmail, sendMail } from "../mail";
import { generateToken, hashToken } from "../tokens";
import { broadcastMembers } from "./workspaces";

export const INVITE_TTL_DAYS = 7;

export const inviteUrl = (token: string) => `${appUrl()}/invite/${token}`;

export async function listPendingInvites(userId: string, workspaceId: string) {
  await requireWorkspace(db, userId, workspaceId, "members:manage");
  return db
    .select({
      id: invites.id,
      email: invites.email,
      role: invites.role,
      expiresAt: invites.expiresAt,
      createdAt: invites.createdAt,
    })
    .from(invites)
    .where(and(eq(invites.workspaceId, workspaceId), isNull(invites.acceptedAt), gt(invites.expiresAt, new Date())))
    .orderBy(desc(invites.createdAt));
}

/**
 * Creates (or refreshes) an invite and emails the link. Returns the link once,
 * so the owner can also copy it; only the token's hash is persisted.
 */
export async function createInvite(userId: string, input: unknown) {
  const { workspaceId, email, role } = inviteSchema.parse(input);
  const { invite, token, workspaceName, inviterName } = await db.transaction(async (tx) => {
    await requireWorkspace(tx, userId, workspaceId, "members:manage");
    const [existingMember] = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.workspaceId, workspaceId)))
      .where(eq(users.email, email));
    if (existingMember) throw conflict(`${email} is already a member of this workspace.`);

    // One live invite per address: re-inviting replaces the old link.
    await tx
      .delete(invites)
      .where(and(eq(invites.workspaceId, workspaceId), eq(invites.email, email), isNull(invites.acceptedAt)));

    const token = generateToken();
    const [invite] = await tx
      .insert(invites)
      .values({
        workspaceId,
        email,
        role,
        tokenHash: hashToken(token),
        invitedById: userId,
        expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();
    const [workspace] = await tx
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));
    const [inviter] = await tx.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId));
    return {
      invite,
      token,
      workspaceName: workspace.name,
      inviterName: inviter.name ?? inviter.email,
    };
  });

  const url = inviteUrl(token);
  await sendMail({
    to: email,
    subject: `${inviterName} invited you to ${workspaceName}`,
    ...actionEmail({
      heading: `Join ${workspaceName}`,
      body: `${inviterName} invited you to collaborate in ${workspaceName} as ${roleLabels[role].toLowerCase()}. This link expires in ${INVITE_TTL_DAYS} days.`,
      cta: "Accept invite",
      url,
    }),
  });
  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    url,
  };
}

export async function revokeInvite(userId: string, inviteId: string) {
  const [invite] = await db.select().from(invites).where(eq(invites.id, inviteId));
  if (!invite) throw notFound("Invite");
  await requireWorkspace(db, userId, invite.workspaceId, "members:manage");
  await db.delete(invites).where(eq(invites.id, inviteId));
}

export type InviteStatus = "valid" | "expired" | "used" | "invalid";

/** Public lookup for the accept page. Never reveals anything for unknown tokens. */
export async function inspectInvite(token: string) {
  const [row] = await db
    .select({
      invite: invites,
      workspace: { name: workspaces.name, slug: workspaces.slug },
    })
    .from(invites)
    .innerJoin(workspaces, eq(workspaces.id, invites.workspaceId))
    .where(eq(invites.tokenHash, hashToken(token)));
  if (!row) return { status: "invalid" as const };
  const status: InviteStatus = row.invite.acceptedAt ? "used" : row.invite.expiresAt < new Date() ? "expired" : "valid";
  return {
    status,
    email: row.invite.email,
    role: row.invite.role,
    workspace: row.workspace,
  };
}

/**
 * The signed-in account must own the invited address. Email sign-in proves
 * that by construction; Google accounts are verified by Google.
 */
export async function acceptInvite(userId: string, token: string) {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(invites)
      .where(eq(invites.tokenHash, hashToken(token)))
      .for("update");
    if (!invite) throw notFound("Invite");
    if (invite.acceptedAt) throw conflict("This invite has already been used.");
    if (invite.expiresAt < new Date()) throw conflict("This invite has expired. Ask for a new one.");

    const [user] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId));
    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw forbidden(`This invite was sent to ${invite.email}. Sign in with that address to accept it.`);
    }

    const [workspace] = await tx.select().from(workspaces).where(eq(workspaces.id, invite.workspaceId));
    const existing = await getRole(tx, invite.workspaceId, userId);
    if (!existing) {
      await tx.insert(memberships).values({ workspaceId: invite.workspaceId, userId, role: invite.role });
      await broadcastMembers(tx, invite.workspaceId, userId);
    }
    await tx.update(invites).set({ acceptedAt: new Date() }).where(eq(invites.id, invite.id));
    return { slug: workspace.slug };
  });
}
