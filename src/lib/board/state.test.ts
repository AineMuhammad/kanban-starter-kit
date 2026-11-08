import { describe, expect, it } from "vitest";
import { applyEvent, cardsByColumn, fromSnapshot, orderedColumns, patchCard } from "./state";
import type { BoardSnapshot, CardSummary } from "./types";

const card = (id: string, columnId: string, position: string, version = 1): CardSummary => ({
  id,
  columnId,
  title: id,
  position,
  dueDate: null,
  hasDescription: false,
  assigneeIds: [],
  labelIds: [],
  checklist: { done: 0, total: 0 },
  commentCount: 0,
  version,
});

const snapshot: BoardSnapshot = {
  board: { id: "b", name: "Board", workspaceId: "w" },
  columns: [
    { id: "c2", name: "Done", position: "a1", version: 1 },
    { id: "c1", name: "To do", position: "a0", version: 1 },
  ],
  cards: [card("x", "c1", "a1"), card("y", "c1", "a0"), card("z", "c2", "a0")],
  labels: [{ id: "l1", name: "Bug", color: "red" }],
  members: [],
  cursor: 0,
};

describe("board state", () => {
  it("derives order from positions", () => {
    const state = fromSnapshot(snapshot);
    expect(orderedColumns(state).map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(
      cardsByColumn(state)
        .get("c1")!
        .map((c) => c.id),
    ).toEqual(["y", "x"]);
  });

  it("applies newer versions and ignores stale ones", () => {
    let state = fromSnapshot(snapshot);
    state = applyEvent(state, {
      type: "card.upserted",
      card: card("x", "c2", "a5", 3),
    });
    expect(state.cards.find((c) => c.id === "x")).toMatchObject({
      columnId: "c2",
      version: 3,
    });
    state = applyEvent(state, {
      type: "card.upserted",
      card: card("x", "c1", "a0", 2),
    });
    expect(state.cards.find((c) => c.id === "x")).toMatchObject({
      columnId: "c2",
      version: 3,
    });
  });

  it("is idempotent", () => {
    const event = {
      type: "card.upserted" as const,
      card: card("n", "c1", "a2"),
    };
    const once = applyEvent(fromSnapshot(snapshot), event);
    expect(applyEvent(once, event).cards).toEqual(once.cards);
  });

  it("never resurrects deleted cards from late events", () => {
    let state = applyEvent(fromSnapshot(snapshot), {
      type: "card.deleted",
      cardId: "x",
    });
    state = applyEvent(state, {
      type: "card.upserted",
      card: card("x", "c1", "a1", 9),
    });
    expect(state.cards.some((c) => c.id === "x")).toBe(false);
  });

  it("drops a deleted column's cards", () => {
    const state = applyEvent(fromSnapshot(snapshot), {
      type: "column.deleted",
      columnId: "c1",
    });
    expect(state.cards.map((c) => c.id)).toEqual(["z"]);
    expect(
      applyEvent(state, {
        type: "card.upserted",
        card: card("new", "c1", "a3"),
      }).cards,
    ).toHaveLength(1);
  });

  it("strips deleted labels from cards", () => {
    let state = patchCard(fromSnapshot(snapshot), "x", { labelIds: ["l1"] });
    state = applyEvent(state, { type: "label.deleted", labelId: "l1" });
    expect(state.labels).toEqual([]);
    expect(state.cards.find((c) => c.id === "x")!.labelIds).toEqual([]);
  });

  it("converges regardless of the order two users' events arrive in", () => {
    const a = {
      type: "card.upserted" as const,
      card: card("x", "c2", "a1", 2),
    };
    const b = {
      type: "card.upserted" as const,
      card: card("y", "c2", "a2", 2),
    };
    const ab = applyEvent(applyEvent(fromSnapshot(snapshot), a), b);
    const ba = applyEvent(applyEvent(fromSnapshot(snapshot), b), a);
    expect(cardsByColumn(ab)).toEqual(cardsByColumn(ba));
  });

  it("marks the board as gone when it is deleted", () => {
    expect(
      applyEvent(fromSnapshot(snapshot), {
        type: "board.deleted",
        boardId: "b",
      }).gone,
    ).toBe(true);
  });
});
