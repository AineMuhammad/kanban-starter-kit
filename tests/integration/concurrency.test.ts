import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../../src/server/db";
import { cards } from "../../src/server/db/schema";
import { readEventsSince } from "../../src/server/realtime";
import { moveCard } from "../../src/server/services/cards";
import { moveColumn } from "../../src/server/services/columns";
import { addCards, columnPositions, columnTitles, createTeam } from "./fixtures";

describe("two users moving cards at the same time", () => {
  it("gives both cards distinct positions when they are dropped into the same gap", async () => {
    const { owner, member, columns } = await createTeam();
    const [todo, doing] = columns;
    const [a, b] = await addCards(owner.id, todo.id, ["A", "B"]);
    const [x] = await addCards(owner.id, doing.id, ["X"]);
    const [y] = await addCards(member.id, doing.id, ["Y"]);

    // Both users drop "between A and B" simultaneously.
    const placement = { afterId: a.id, beforeId: b.id };
    const [movedX, movedY] = await Promise.all([
      moveCard(owner.id, { cardId: x.id, toColumnId: todo.id, placement }),
      moveCard(member.id, { cardId: y.id, toColumnId: todo.id, placement }),
    ]);

    expect(movedX.position).not.toBe(movedY.position);
    const titles = await columnTitles(todo.id);
    expect(titles[0]).toBe("A");
    expect(titles.at(-1)).toBe("B");
    expect(titles.slice(1, 3).sort()).toEqual(["X", "Y"]);
    expect(await columnTitles(doing.id)).toEqual([]);
  });

  it("leaves a card in exactly one place when both users move it at once", async () => {
    const { owner, member, columns } = await createTeam();
    const [todo, doing, done] = columns;
    const [card] = await addCards(owner.id, todo.id, ["Shared"]);

    await Promise.all([
      moveCard(owner.id, {
        cardId: card.id,
        toColumnId: doing.id,
        placement: {},
      }),
      moveCard(member.id, {
        cardId: card.id,
        toColumnId: done.id,
        placement: {},
      }),
    ]);

    const rows = await db.select().from(cards).where(eq(cards.id, card.id));
    expect(rows).toHaveLength(1);
    const inDoing = await columnTitles(doing.id);
    const inDone = await columnTitles(done.id);
    expect(inDoing.length + inDone.length).toBe(1);
    expect(await columnTitles(todo.id)).toEqual([]);
  });

  it("does not deadlock or lose cards when users anchor on each other's moving cards", async () => {
    const { owner, member, columns } = await createTeam();
    const [todo, doing] = columns;
    const [a, b] = await addCards(owner.id, todo.id, ["A", "B"]);

    await Promise.all([
      moveCard(owner.id, {
        cardId: a.id,
        toColumnId: doing.id,
        placement: { afterId: b.id },
      }),
      moveCard(member.id, {
        cardId: b.id,
        toColumnId: doing.id,
        placement: { afterId: a.id },
      }),
    ]);

    const titles = await columnTitles(doing.id);
    expect(titles.sort()).toEqual(["A", "B"]);
    const positions = (await columnPositions(doing.id)).map((row) => row.position);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("keeps positions unique and the event log gap-free under a burst of concurrent moves", async () => {
    const { owner, member, board, columns } = await createTeam();
    const titles = Array.from({ length: 12 }, (_, i) => `Card ${i + 1}`);
    const created = await addCards(owner.id, columns[0].id, titles);

    const moves = Array.from({ length: 40 }, (_, i) => {
      const actor = i % 2 === 0 ? owner : member;
      const card = created[(i * 7) % created.length];
      const anchor = created[(i * 5 + 3) % created.length];
      const target = columns[i % columns.length];
      return () =>
        moveCard(actor.id, {
          cardId: card.id,
          toColumnId: target.id,
          placement: anchor.id === card.id ? {} : { afterId: anchor.id },
        });
    });
    await Promise.all(moves.map((move) => move()));

    const all = await db.select().from(cards).where(eq(cards.boardId, board.id));
    expect(all).toHaveLength(created.length);
    for (const column of columns) {
      const positions = (await columnPositions(column.id)).map((row) => row.position);
      expect(new Set(positions).size).toBe(positions.length);
    }

    // Event ids are strictly increasing and replaying them reproduces the database state.
    const events = await readEventsSince(board.id, 0, 10_000);
    const ids = events.map((event) => event.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    const replayed = new Map<string, { columnId: string; position: string }>();
    for (const event of events) if (event.type === "card.upserted") replayed.set(event.card.id, event.card);
    for (const row of all) {
      expect(replayed.get(row.id)).toMatchObject({
        columnId: row.columnId,
        position: row.position,
      });
    }
  });

  it("orders concurrent column moves without collisions", async () => {
    const { owner, member, columns } = await createTeam();
    const [first, second, third] = columns;
    const [left, right] = await Promise.all([
      moveColumn(owner.id, {
        columnId: third.id,
        placement: { afterId: null, beforeId: first.id },
      }),
      moveColumn(member.id, {
        columnId: second.id,
        placement: { afterId: null, beforeId: first.id },
      }),
    ]);
    expect(left.position).not.toBe(right.position);
  });
});
