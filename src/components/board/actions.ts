import { patchCard, patchColumn, type BoardState } from "@/lib/board/state";
import type { CardSummary, LabelDTO } from "@/lib/board/types";
import type { LabelColor } from "@/lib/board/labels";
import { placeAmong, sortByPosition, type Placement } from "@/lib/ordering";
import * as server from "@/server/actions/board";
import type { BoardStore } from "./store";

/** Applies a placement locally the same way the server will, rebalancing if needed. */
function placeLocally<T extends { id: string; position: string }>(siblings: T[], placement: Placement, id: string) {
  const result = placeAmong(sortByPosition(siblings), placement, id);
  const rebalanced = new Map((result.rebalanced ?? []).map((item) => [item.id, item.position]));
  return { position: result.position, rebalanced };
}

const upsertCard = (card: CardSummary) => [{ type: "card.upserted" as const, card }];

/** Every board mutation: optimistic locally, confirmed or rolled back by the server. */
export function boardActions(store: BoardStore) {
  const state = () => store.getState();
  const boardId = () => state().board.id;

  return {
    moveCard(cardId: string, toColumnId: string, placement: Placement) {
      const siblings = state().cards.filter((c) => c.columnId === toColumnId && c.id !== cardId);
      const { position, rebalanced } = placeLocally(siblings, placement, cardId);
      return store.mutate({
        touched: { cards: [cardId, ...rebalanced.keys()] },
        optimistic: (s) => ({
          ...s,
          cards: s.cards.map((c) =>
            c.id === cardId
              ? { ...c, columnId: toColumnId, position }
              : rebalanced.has(c.id)
                ? { ...c, position: rebalanced.get(c.id)! }
                : c,
          ),
        }),
        run: () => server.moveCard({ cardId, toColumnId, placement }),
        confirm: upsertCard,
      });
    },

    moveColumn(columnId: string, placement: Placement) {
      const siblings = state().columns.filter((c) => c.id !== columnId);
      const { position, rebalanced } = placeLocally(siblings, placement, columnId);
      return store.mutate({
        touched: { columns: [columnId, ...rebalanced.keys()] },
        optimistic: (s) => ({
          ...s,
          columns: s.columns.map((c) =>
            c.id === columnId
              ? { ...c, position }
              : rebalanced.has(c.id)
                ? { ...c, position: rebalanced.get(c.id)! }
                : c,
          ),
        }),
        run: () => server.moveColumn({ columnId, placement }),
        confirm: (column) => [{ type: "column.upserted", column }],
      });
    },

    createCard(columnId: string, title: string) {
      const id = crypto.randomUUID();
      const siblings = state().cards.filter((c) => c.columnId === columnId);
      const { position } = placeLocally(siblings, { beforeId: null }, id);
      const draft: CardSummary = {
        id,
        columnId,
        title: title.trim(),
        position,
        dueDate: null,
        hasDescription: false,
        assigneeIds: [],
        labelIds: [],
        checklist: { done: 0, total: 0 },
        commentCount: 0,
        version: 0,
      };
      return store.mutate({
        touched: { cards: [id] },
        optimistic: (s) => ({ ...s, cards: [...s.cards, draft] }),
        run: () => server.createCard({ id, columnId, title }),
        confirm: upsertCard,
      });
    },

    updateCard(cardId: string, patch: { title?: string; description?: string; dueDate?: string | null }) {
      const local: Partial<CardSummary> = {};
      if (patch.title !== undefined) local.title = patch.title.trim();
      if (patch.dueDate !== undefined) local.dueDate = patch.dueDate;
      if (patch.description !== undefined) local.hasDescription = patch.description.trim().length > 0;
      return store.mutate({
        touched: { cards: [cardId] },
        optimistic: (s) => patchCard(s, cardId, local),
        run: () => server.updateCard({ cardId, ...patch }),
        confirm: upsertCard,
      });
    },

    deleteCard(cardId: string) {
      return store.mutate({
        touched: { cards: [cardId] },
        optimistic: (s) => ({
          ...s,
          cards: s.cards.filter((c) => c.id !== cardId),
        }),
        run: () => server.deleteCard(cardId),
        confirm: () => [{ type: "card.deleted", cardId }],
      });
    },

    setAssignees(cardId: string, userIds: string[]) {
      return store.mutate({
        touched: { cards: [cardId] },
        optimistic: (s) => patchCard(s, cardId, { assigneeIds: [...userIds].sort() }),
        run: () => server.setCardAssignees({ cardId, userIds }),
        confirm: upsertCard,
      });
    },

    setLabels(cardId: string, labelIds: string[]) {
      return store.mutate({
        touched: { cards: [cardId] },
        optimistic: (s) => patchCard(s, cardId, { labelIds: [...labelIds].sort() }),
        run: () => server.setCardLabels({ cardId, labelIds }),
        confirm: upsertCard,
      });
    },

    createColumn(name: string) {
      const id = crypto.randomUUID();
      const { position } = placeLocally(state().columns, { beforeId: null }, id);
      return store.mutate({
        touched: { columns: [id] },
        optimistic: (s) => ({
          ...s,
          columns: [...s.columns, { id, name: name.trim(), position, version: 0 }],
        }),
        run: () => server.createColumn({ id, boardId: boardId(), name }),
        confirm: (column) => [{ type: "column.upserted", column }],
      });
    },

    renameColumn(columnId: string, name: string) {
      return store.mutate({
        touched: { columns: [columnId] },
        optimistic: (s) => patchColumn(s, columnId, { name: name.trim() }),
        run: () => server.renameColumn({ columnId, name }),
        confirm: (column) => [{ type: "column.upserted", column }],
      });
    },

    deleteColumn(columnId: string) {
      const cardIds = state()
        .cards.filter((c) => c.columnId === columnId)
        .map((c) => c.id);
      return store.mutate({
        touched: { columns: [columnId], cards: cardIds },
        optimistic: (s: BoardState) => ({
          ...s,
          columns: s.columns.filter((c) => c.id !== columnId),
          cards: s.cards.filter((c) => c.columnId !== columnId),
        }),
        run: () => server.deleteColumn(columnId),
        confirm: () => [{ type: "column.deleted", columnId }],
      });
    },

    createLabel(name: string, color: LabelColor) {
      return store.mutate<LabelDTO>({
        run: () => server.createLabel({ boardId: boardId(), name, color }),
        confirm: (label) => [{ type: "label.upserted", label }],
      });
    },

    updateLabel(labelId: string, name: string, color: LabelColor) {
      return store.mutate({
        touched: { labels: [labelId] },
        optimistic: (s) => ({
          ...s,
          labels: s.labels.map((l) => (l.id === labelId ? { ...l, name, color } : l)),
        }),
        run: () => server.updateLabel({ labelId, name, color }),
        confirm: (label) => [{ type: "label.upserted", label }],
      });
    },

    deleteLabel(labelId: string) {
      const affected = state()
        .cards.filter((c) => c.labelIds.includes(labelId))
        .map((c) => c.id);
      return store.mutate({
        touched: { labels: [labelId], cards: affected },
        optimistic: (s) => ({
          ...s,
          labels: s.labels.filter((l) => l.id !== labelId),
          cards: s.cards.map((c) =>
            c.labelIds.includes(labelId) ? { ...c, labelIds: c.labelIds.filter((id) => id !== labelId) } : c,
          ),
        }),
        run: () => server.deleteLabel(labelId),
        confirm: () => [{ type: "label.deleted", labelId }],
      });
    },
  };
}

export type BoardActions = ReturnType<typeof boardActions>;
