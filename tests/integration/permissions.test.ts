import { describe, expect, it } from "vitest";
import { AppError } from "../../src/server/errors";
import { deleteBoard, getBoardSnapshot, renameBoard, createBoard } from "../../src/server/services/boards";
import {
  addChecklistItem,
  addComment,
  createLabel,
  deleteComment,
  editComment,
} from "../../src/server/services/card-content";
import {
  createCard,
  deleteCard,
  getCardDetail,
  moveCard,
  setCardAssignees,
  setCardLabels,
  updateCard,
} from "../../src/server/services/cards";
import { createColumn, deleteColumn, moveColumn, renameColumn } from "../../src/server/services/columns";
import { createInvite } from "../../src/server/services/invites";
import { changeMemberRole, removeMember, renameWorkspace } from "../../src/server/services/workspaces";
import { addCards, columnTitles, createTeam, createUser } from "./fixtures";

async function expectCode(promise: Promise<unknown>, code: AppError["code"]) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error, `expected ${code}`).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
}

describe("viewer permissions", () => {
  it("can read the board and card details", async () => {
    const { owner, viewer, board, columns } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Readable"]);
    const snapshot = await getBoardSnapshot(viewer.id, board.id);
    expect(snapshot.cards.map((c) => c.title)).toEqual(["Readable"]);
    expect(snapshot.role).toBe("viewer");
    expect((await getCardDetail(viewer.id, card.id)).card.title).toBe("Readable");
  });

  it("is rejected by every board write and nothing changes", async () => {
    const { owner, viewer, board, columns } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Locked"]);
    const before = await getBoardSnapshot(owner.id, board.id);
    const labelId = before.labels[0].id;

    const attempts: (() => Promise<unknown>)[] = [
      () => createCard(viewer.id, { columnId: columns[0].id, title: "Nope" }),
      () =>
        moveCard(viewer.id, {
          cardId: card.id,
          toColumnId: columns[1].id,
          placement: {},
        }),
      () => updateCard(viewer.id, { cardId: card.id, title: "Renamed" }),
      () => deleteCard(viewer.id, card.id),
      () => setCardAssignees(viewer.id, { cardId: card.id, userIds: [viewer.id] }),
      () => setCardLabels(viewer.id, { cardId: card.id, labelIds: [labelId] }),
      () => addChecklistItem(viewer.id, { cardId: card.id, text: "Item" }),
      () => addComment(viewer.id, { cardId: card.id, body: "Hello" }),
      () => createColumn(viewer.id, { boardId: board.id, name: "New" }),
      () => renameColumn(viewer.id, { columnId: columns[0].id, name: "Renamed" }),
      () => moveColumn(viewer.id, { columnId: columns[0].id, placement: {} }),
      () => deleteColumn(viewer.id, columns[0].id),
      () => createLabel(viewer.id, { boardId: board.id, name: "L", color: "red" }),
      () => renameBoard(viewer.id, { boardId: board.id, name: "Renamed" }),
      () => deleteBoard(viewer.id, board.id),
      () =>
        createBoard(viewer.id, {
          workspaceId: board.workspaceId,
          name: "Mine",
        }),
    ];
    for (const attempt of attempts) await expectCode(attempt(), "FORBIDDEN");

    const after = await getBoardSnapshot(owner.id, board.id);
    expect(after.cards).toEqual(before.cards);
    expect(after.columns).toEqual(before.columns);
    expect(after.board).toEqual(before.board);
    expect(after.cursor).toBe(before.cursor);
    expect(await columnTitles(columns[0].id)).toEqual(["Locked"]);
  });

  it("cannot edit or delete other people's comments", async () => {
    const { owner, viewer, columns } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Discuss"]);
    const comment = await addComment(owner.id, {
      cardId: card.id,
      body: "Owner note",
    });
    await expectCode(editComment(viewer.id, { commentId: comment.id, body: "Hacked" }), "FORBIDDEN");
    await expectCode(deleteComment(viewer.id, comment.id), "FORBIDDEN");
  });
});

describe("other roles", () => {
  it("hides boards from people outside the workspace", async () => {
    const { board, columns, owner } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Secret"]);
    const outsider = await createUser("Outsider");
    await expectCode(getBoardSnapshot(outsider.id, board.id), "NOT_FOUND");
    await expectCode(getCardDetail(outsider.id, card.id), "NOT_FOUND");
    await expectCode(
      moveCard(outsider.id, {
        cardId: card.id,
        toColumnId: columns[1].id,
        placement: {},
      }),
      "NOT_FOUND",
    );
  });

  it("lets members edit content but not manage the workspace", async () => {
    const { owner, member, viewer, workspace, board, columns } = await createTeam();
    const [card] = await addCards(member.id, columns[0].id, ["By member"]);
    await moveCard(member.id, {
      cardId: card.id,
      toColumnId: columns[1].id,
      placement: {},
    });
    await addComment(member.id, { cardId: card.id, body: "Done" });

    await expectCode(deleteBoard(member.id, board.id), "FORBIDDEN");
    await expectCode(renameWorkspace(member.id, { workspaceId: workspace.id, name: "Mine" }), "FORBIDDEN");
    await expectCode(
      createInvite(member.id, {
        workspaceId: workspace.id,
        email: "x@example.test",
        role: "member",
      }),
      "FORBIDDEN",
    );
    await expectCode(
      changeMemberRole(member.id, {
        workspaceId: workspace.id,
        userId: viewer.id,
        role: "owner",
      }),
      "FORBIDDEN",
    );
    await expectCode(removeMember(member.id, { workspaceId: workspace.id, userId: owner.id }), "FORBIDDEN");
  });

  it("lets owners moderate comments", async () => {
    const { owner, member, columns } = await createTeam();
    const [card] = await addCards(member.id, columns[0].id, ["Card"]);
    const comment = await addComment(member.id, {
      cardId: card.id,
      body: "Rude",
    });
    await deleteComment(owner.id, comment.id);
    expect((await getCardDetail(owner.id, card.id)).comments).toHaveLength(0);
  });

  it("takes effect immediately when a member is demoted to viewer", async () => {
    const { owner, member, workspace, columns } = await createTeam();
    const [card] = await addCards(member.id, columns[0].id, ["Card"]);
    await changeMemberRole(owner.id, {
      workspaceId: workspace.id,
      userId: member.id,
      role: "viewer",
    });
    await expectCode(
      moveCard(member.id, {
        cardId: card.id,
        toColumnId: columns[1].id,
        placement: {},
      }),
      "FORBIDDEN",
    );
  });

  it("never leaves a workspace without an owner", async () => {
    const { owner, workspace } = await createTeam();
    await expectCode(
      changeMemberRole(owner.id, {
        workspaceId: workspace.id,
        userId: owner.id,
        role: "member",
      }),
      "CONFLICT",
    );
    await expectCode(removeMember(owner.id, { workspaceId: workspace.id, userId: owner.id }), "CONFLICT");
  });

  it("removes a departing member's card assignments", async () => {
    const { owner, member, workspace, board, columns } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Assigned"]);
    await setCardAssignees(owner.id, { cardId: card.id, userIds: [member.id] });
    await removeMember(member.id, {
      workspaceId: workspace.id,
      userId: member.id,
    });
    const snapshot = await getBoardSnapshot(owner.id, board.id);
    expect(snapshot.cards[0].assigneeIds).toEqual([]);
    expect(snapshot.members.map((m) => m.id)).not.toContain(member.id);
  });

  it("only allows workspace members as assignees", async () => {
    const { owner, columns } = await createTeam();
    const [card] = await addCards(owner.id, columns[0].id, ["Card"]);
    const outsider = await createUser("Outsider");
    await expectCode(setCardAssignees(owner.id, { cardId: card.id, userIds: [outsider.id] }), "INVALID");
  });
});
