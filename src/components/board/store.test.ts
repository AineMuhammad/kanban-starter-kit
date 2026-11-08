import { beforeEach, describe, expect, it, vi } from "vitest";
import { patchCard } from "@/lib/board/state";
import type { BoardSnapshot, CardSummary } from "@/lib/board/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
// The store only needs the mutation helpers' type; keep server code out of unit tests.
vi.mock("./actions", () => ({ boardActions: vi.fn() }));

const { BoardStore } = await import("./store");
const { toast } = await import("sonner");

const card = (id: string, columnId: string, version = 1): CardSummary => ({
  id,
  columnId,
  title: id,
  position: "a0",
  dueDate: null,
  hasDescription: false,
  assigneeIds: [],
  labelIds: [],
  checklist: { done: 0, total: 0 },
  commentCount: 0,
  version,
});

const snapshot = (): BoardSnapshot => ({
  board: { id: "b1", name: "Board", workspaceId: "w1" },
  columns: [
    { id: "todo", name: "To do", position: "a0", version: 1 },
    { id: "done", name: "Done", position: "a1", version: 1 },
  ],
  cards: [card("x", "todo")],
  labels: [],
  members: [],
  cursor: 5,
});

describe("BoardStore", () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(snapshot()), { status: 200 })));
  });

  it("applies optimistic updates immediately and merges the confirmed result", async () => {
    const store = new BoardStore(snapshot(), "member", "u1");
    let resolve!: (value: { ok: true; data: CardSummary }) => void;
    const pending = store.mutate<CardSummary>({
      touched: { cards: ["x"] },
      optimistic: (s) => patchCard(s, "x", { columnId: "done" }),
      run: () => new Promise((r) => (resolve = r)),
      confirm: (data) => [{ type: "card.upserted", card: data }],
    });
    expect(store.getState().cards[0].columnId).toBe("done");

    resolve({ ok: true, data: { ...card("x", "done", 2), position: "a5" } });
    await pending;
    expect(store.getState().cards[0]).toMatchObject({ columnId: "done", position: "a5", version: 2 });
  });

  it("rolls back exactly the touched entities when the server rejects, then resyncs", async () => {
    const store = new BoardStore(snapshot(), "member", "u1");
    const result = await store.mutate({
      touched: { cards: ["x"] },
      optimistic: (s) => patchCard(s, "x", { columnId: "done" }),
      run: async () => ({ ok: false as const, error: "Nope", code: "FORBIDDEN" as const }),
    });
    expect(result).toBeNull();
    expect(store.getState().cards[0].columnId).toBe("todo");
    expect(toast.error).toHaveBeenCalledWith("Nope");
    expect(fetch).toHaveBeenCalledWith("/api/boards/b1/snapshot", expect.anything());
  });

  it("removes optimistically created entities on failure", async () => {
    const store = new BoardStore(snapshot(), "member", "u1");
    await store.mutate({
      touched: { cards: ["new"] },
      optimistic: (s) => ({ ...s, cards: [...s.cards, card("new", "todo", 0)] }),
      run: async () => ({ ok: false as const, error: "Offline", code: "INTERNAL" as const }),
    });
    expect(store.getState().cards.map((c) => c.id)).toEqual(["x"]);
  });

  it("treats a thrown network error as a failure", async () => {
    const store = new BoardStore(snapshot(), "member", "u1");
    await store.mutate({
      touched: { cards: ["x"] },
      optimistic: (s) => patchCard(s, "x", { title: "Edited" }),
      run: () => Promise.reject(new Error("fetch failed")),
    });
    expect(store.getState().cards[0].title).toBe("x");
    expect(toast.error).toHaveBeenCalledWith("Network error. Your change was not saved.");
  });

  it("keeps the newest cursor from streamed events", () => {
    const store = new BoardStore(snapshot(), "viewer", "u1");
    store.applyEvents([{ id: 9, type: "card.upserted", card: card("y", "done") }]);
    expect(store.getState().cursor).toBe(9);
    expect(store.getState().cards).toHaveLength(2);
    expect(store.can("board:edit-content")).toBe(false);
  });

  it("marks the board gone when a resync is refused", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 404 })));
    const store = new BoardStore(snapshot(), "member", "u1");
    expect(await store.resync()).toBe(false);
    expect(store.getState().gone).toBe(true);
  });
});
