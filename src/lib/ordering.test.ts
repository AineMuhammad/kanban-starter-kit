import { describe, expect, it } from "vitest";
import {
  comparePositions,
  keyBetween,
  MAX_KEY_LENGTH,
  placeAmong,
  placementFromIndex,
  resolveInsertIndex,
  sortByPosition,
  type Positioned,
} from "./ordering";

const list = (...ids: string[]): Positioned[] => {
  let previous: string | null = null;
  return ids.map((id) => {
    previous = keyBetween(previous, null);
    return { id, position: previous };
  });
};

/** Applies a placement to a sorted list the way the server does. */
function move(items: Positioned[], id: string, placement: Parameters<typeof placeAmong>[1]): Positioned[] {
  const siblings = sortByPosition(items.filter((item) => item.id !== id));
  const result = placeAmong(siblings, placement, id);
  const rebalanced = new Map((result.rebalanced ?? []).map((item) => [item.id, item.position]));
  const next = siblings.map((item) => ({
    ...item,
    position: rebalanced.get(item.id) ?? item.position,
  }));
  return sortByPosition([...next, { id, position: result.position }]);
}

describe("comparePositions", () => {
  it("uses byte order, not locale order", () => {
    expect(comparePositions("Z", "a")).toBeLessThan(0);
    expect(["a0", "Zz", "a1", "A"].sort(comparePositions)).toEqual(["A", "Zz", "a0", "a1"]);
  });
});

describe("resolveInsertIndex", () => {
  const items = list("a", "b", "c");
  it("prefers the after-anchor", () => expect(resolveInsertIndex(items, { afterId: "a", beforeId: "c" })).toBe(1));
  it("falls back to the before-anchor", () =>
    expect(resolveInsertIndex(items, { afterId: "gone", beforeId: "c" })).toBe(2));
  it("puts explicit top placements first", () => expect(resolveInsertIndex(items, { afterId: null })).toBe(0));
  it("defaults to the end", () => expect(resolveInsertIndex(items, {})).toBe(3));
  it("goes to the top when the before-anchor is gone but the intent was the top", () =>
    expect(resolveInsertIndex(items, { afterId: null, beforeId: "gone" })).toBe(0));
  it("goes to the end when both anchors are gone", () =>
    expect(resolveInsertIndex(items, { afterId: "x", beforeId: "y" })).toBe(3));
});

describe("placeAmong", () => {
  it("creates a key strictly between the actual neighbours", () => {
    const items = list("a", "b");
    const { position } = placeAmong(items, { afterId: "a" }, "new");
    expect(position > items[0].position && position < items[1].position).toBe(true);
  });

  it("never collides with a hidden card between two visible ones", () => {
    // Client sees A and C (B is filtered out) and drops between them: B must not be duplicated.
    const items = list("a", "b", "c");
    const { position } = placeAmong(items, { afterId: "a", beforeId: "c" }, "new");
    expect(items.map((item) => item.position)).not.toContain(position);
  });

  it("keeps keys short by rebalancing under pathological insertion", () => {
    let items = list("first", "last");
    for (let i = 0; i < 500; i++)
      items = move([...items, { id: `n${i}`, position: "" }], `n${i}`, {
        afterId: "first",
      });
    expect(items[0].id).toBe("first");
    expect(items.at(-1)!.id).toBe("last");
    expect(items[1].id).toBe("n499");
    expect(Math.max(...items.map((item) => item.position.length))).toBeLessThanOrEqual(MAX_KEY_LENGTH);
    expect(new Set(items.map((item) => item.position)).size).toBe(items.length);
  });

  it("matches a plain array model over thousands of random moves", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let items = list(...Array.from({ length: 20 }, (_, i) => `c${i}`));
    let model = items.map((item) => item.id);
    for (let step = 0; step < 5000; step++) {
      const id = model[Math.floor(rand() * model.length)];
      const rest = model.filter((x) => x !== id);
      const index = Math.floor(rand() * (rest.length + 1));
      items = move(items, id, placementFromIndex(rest, index));
      rest.splice(index, 0, id);
      model = rest;
    }
    expect(items.map((item) => item.id)).toEqual(model);
  });
});

describe("placementFromIndex", () => {
  it("describes a drop slot by its neighbours", () => {
    expect(placementFromIndex(["a", "b"], 0)).toEqual({
      afterId: null,
      beforeId: "a",
    });
    expect(placementFromIndex(["a", "b"], 1)).toEqual({
      afterId: "a",
      beforeId: "b",
    });
    expect(placementFromIndex(["a", "b"], 2)).toEqual({
      afterId: "b",
      beforeId: null,
    });
  });
});
