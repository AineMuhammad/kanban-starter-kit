import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db } from "../../src/server/db";
import { invites } from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors";
import { getBoardSnapshot } from "../../src/server/services/boards";
import { addChecklistItem, addComment, updateChecklistItem } from "../../src/server/services/card-content";
import { getCardDetail, moveCard, setCardLabels, updateCard } from "../../src/server/services/cards";
import { acceptInvite, createInvite, inspectInvite, listPendingInvites } from "../../src/server/services/invites";
import { createWorkspace, getWorkspaceBySlug, listWorkspaces } from "../../src/server/services/workspaces";
import { readEventsSince } from "../../src/server/realtime";
import { addCards, createTeam, createUser } from "./fixtures";

vi.spyOn(console, "info").mockImplementation(() => {});

const tokenFrom = (url: string) => url.split("/invite/")[1];

describe("workspaces", () => {
  it("creates a unique slug per workspace and makes the creator the owner", async () => {
    const user = await createUser("Founder");
    const first = await createWorkspace(user.id, { name: "Acme Inc." });
    const second = await createWorkspace(user.id, { name: "Acme Inc." });
    expect(first.slug).toBe("acme-inc");
    expect(second.slug).not.toBe(first.slug);
    const list = await listWorkspaces(user.id);
    expect(list.map((w) => w.role)).toEqual(["owner", "owner"]);
    expect((await getWorkspaceBySlug(user.id, first.slug)).id).toBe(first.id);
  });
});

describe("invites", () => {
  it("lets the invited address join with the invited role, once", async () => {
    const { owner, workspace } = await createTeam({});
    const invitee = await createUser("Invitee");
    const invite = await createInvite(owner.id, {
      workspaceId: workspace.id,
      email: invitee.email.toUpperCase(),
      role: "viewer",
    });
    const token = tokenFrom(invite.url);

    expect(await inspectInvite(token)).toMatchObject({
      status: "valid",
      role: "viewer",
      email: invitee.email,
    });
    expect(await listPendingInvites(owner.id, workspace.id)).toHaveLength(1);

    await acceptInvite(invitee.id, token);
    expect((await getWorkspaceBySlug(invitee.id, workspace.slug)).role).toBe("viewer");
    expect((await inspectInvite(token)).status).toBe("used");
    await expect(acceptInvite(invitee.id, token)).rejects.toThrow(/already been used/);
    expect(await listPendingInvites(owner.id, workspace.id)).toHaveLength(0);
  });

  it("rejects a different signed-in account", async () => {
    const { owner, workspace } = await createTeam({});
    const invite = await createInvite(owner.id, {
      workspaceId: workspace.id,
      email: "someone@example.test",
      role: "member",
    });
    const stranger = await createUser("Stranger");
    const error = await acceptInvite(stranger.id, tokenFrom(invite.url)).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("FORBIDDEN");
  });

  it("rejects expired and unknown tokens", async () => {
    const { owner, workspace } = await createTeam({});
    const invitee = await createUser("Late");
    const invite = await createInvite(owner.id, {
      workspaceId: workspace.id,
      email: invitee.email,
      role: "member",
    });
    await db
      .update(invites)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invites.id, invite.id));
    expect((await inspectInvite(tokenFrom(invite.url))).status).toBe("expired");
    await expect(acceptInvite(invitee.id, tokenFrom(invite.url))).rejects.toThrow(/expired/);
    expect((await inspectInvite("not-a-token")).status).toBe("invalid");
  });

  it("refuses to invite an existing member", async () => {
    const { owner, member, workspace } = await createTeam({ member: 1 });
    await expect(
      createInvite(owner.id, {
        workspaceId: workspace.id,
        email: member.email,
        role: "member",
      }),
    ).rejects.toThrow(/already a member/);
  });
});

describe("activity log and live events", () => {
  it("records a readable history of card changes", async () => {
    const { owner, board, columns } = await createTeam({});
    const [card] = await addCards(owner.id, columns[0].id, ["Ship it"]);
    const snapshot = await getBoardSnapshot(owner.id, board.id);
    await moveCard(owner.id, {
      cardId: card.id,
      toColumnId: columns[1].id,
      placement: {},
    });
    await updateCard(owner.id, {
      cardId: card.id,
      title: "Ship it now",
      dueDate: "2030-01-15",
      description: "**Go**",
    });
    await setCardLabels(owner.id, {
      cardId: card.id,
      labelIds: [snapshot.labels[0].id],
    });
    const item = await addChecklistItem(owner.id, {
      cardId: card.id,
      text: "QA",
    });
    await updateChecklistItem(owner.id, { itemId: item.id, done: true });
    await addComment(owner.id, { cardId: card.id, body: "Looks good" });

    const detail = await getCardDetail(owner.id, card.id);
    expect(detail.activity.map((a) => a.type).reverse()).toEqual([
      "card.created",
      "card.moved",
      "card.renamed",
      "card.description_updated",
      "card.due_changed",
      "card.labels_changed",
      "checklist.added",
      "checklist.completed",
      "comment.added",
    ]);
    expect(detail.activity.find((a) => a.type === "card.moved")?.data).toEqual({
      from: "To do",
      to: "In progress",
    });
    expect(detail.card).toMatchObject({
      title: "Ship it now",
      dueDate: "2030-01-15",
      checklist: { done: 1, total: 1 },
      commentCount: 1,
    });
  });

  it("streams only events after the snapshot cursor", async () => {
    const { owner, board, columns } = await createTeam({});
    await addCards(owner.id, columns[0].id, ["Before"]);
    const { cursor } = await getBoardSnapshot(owner.id, board.id);
    const [after] = await addCards(owner.id, columns[0].id, ["After"]);
    const events = await readEventsSince(board.id, cursor);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "card.upserted",
      actorId: owner.id,
      card: { id: after.id, title: "After" },
    });
  });
});
