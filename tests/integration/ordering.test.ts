import { describe, expect, it } from "vitest";
import { MAX_KEY_LENGTH } from "../../src/lib/ordering";
import { moveCard } from "../../src/server/services/cards";
import { addCards, columnPositions, createTeam } from "./fixtures";

/** Deterministic PRNG so failures are reproducible. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

describe("ordering after many moves", () => {
  it("matches an in-memory model after 300 random moves across columns", async () => {
    const { owner, columns } = await createTeam({});
    const created = await addCards(
      owner.id,
      columns[0].id,
      Array.from({ length: 15 }, (_, i) => `Card ${i}`),
    );
    const model = new Map<string, string[]>(columns.map((column) => [column.id, []]));
    model.set(
      columns[0].id,
      created.map((card) => card.id),
    );

    const rand = random(42);
    for (let step = 0; step < 300; step++) {
      const card = created[Math.floor(rand() * created.length)];
      const from = [...model.entries()].find(([, ids]) => ids.includes(card.id))![0];
      const target = columns[Math.floor(rand() * columns.length)].id;
      model.set(
        from,
        model.get(from)!.filter((id) => id !== card.id),
      );
      const siblings = model.get(target)!;
      const index = Math.floor(rand() * (siblings.length + 1));
      const placement = {
        afterId: index > 0 ? siblings[index - 1] : null,
        beforeId: index < siblings.length ? siblings[index] : null,
      };
      siblings.splice(index, 0, card.id);
      await moveCard(owner.id, {
        cardId: card.id,
        toColumnId: target,
        placement,
      });
    }

    for (const column of columns) {
      const rows = await columnPositions(column.id);
      expect(rows.map((row) => row.id)).toEqual(model.get(column.id));
      expect(new Set(rows.map((row) => row.position)).size).toBe(rows.length);
      for (const row of rows) expect(row.position.length).toBeLessThanOrEqual(MAX_KEY_LENGTH);
    }
  });

  it("rebalances keys when the same gap is used over and over, without changing order", async () => {
    const { owner, columns } = await createTeam({});
    const [column] = columns;
    const [first, last] = await addCards(owner.id, column.id, ["First", "Last"]);
    const movers = await addCards(
      owner.id,
      columns[1].id,
      Array.from({ length: 120 }, (_, i) => `M${i}`),
    );

    // Always insert directly after "First": the worst case for key growth.
    for (const card of movers) {
      await moveCard(owner.id, {
        cardId: card.id,
        toColumnId: column.id,
        placement: { afterId: first.id },
      });
    }

    const rows = await columnPositions(column.id);
    const expected = [first.id, ...movers.map((card) => card.id).reverse(), last.id];
    expect(rows.map((row) => row.id)).toEqual(expected);
    expect(Math.max(...rows.map((row) => row.position.length))).toBeLessThanOrEqual(MAX_KEY_LENGTH);
  });

  it("falls back to sensible placement when the anchor card was moved away", async () => {
    const { owner, columns } = await createTeam({});
    const [todo, doing] = columns;
    const [a, b, c] = await addCards(owner.id, todo.id, ["A", "B", "C"]);
    await moveCard(owner.id, {
      cardId: a.id,
      toColumnId: doing.id,
      placement: {},
    });
    // Client still thinks C should go after A (now in another column) and before B.
    await moveCard(owner.id, {
      cardId: c.id,
      toColumnId: todo.id,
      placement: { afterId: a.id, beforeId: b.id },
    });
    const rows = await columnPositions(todo.id);
    expect(rows.map((row) => row.id)).toEqual([c.id, b.id]);
  });
});
