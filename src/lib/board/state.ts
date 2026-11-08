import { sortByPosition } from "@/lib/ordering";
import type { BoardEvent, BoardSnapshot, CardSummary, ColumnDTO } from "./types";

/**
 * Client-side board state. Entities are keyed by id; ordering is derived from
 * fractional positions, so applying events in any interleaving converges.
 */
export type BoardState = BoardSnapshot & {
  /** Ids removed on this client, so a late upsert can't resurrect them. */
  deleted: ReadonlySet<string>;
  /** Set when the board itself was deleted by someone else. */
  gone: boolean;
};

export function fromSnapshot(snapshot: BoardSnapshot): BoardState {
  return { ...snapshot, deleted: new Set(), gone: false };
}

function upsertVersioned<T extends { id: string; version: number }>(list: T[], next: T): T[] {
  const index = list.findIndex((item) => item.id === next.id);
  if (index === -1) return [...list, next];
  if (list[index].version > next.version) return list;
  const copy = [...list];
  copy[index] = next;
  return copy;
}

function upsertById<T extends { id: string }>(list: T[], next: T): T[] {
  const index = list.findIndex((item) => item.id === next.id);
  if (index === -1) return [...list, next];
  const copy = [...list];
  copy[index] = next;
  return copy;
}

function withDeleted(state: BoardState, ...ids: string[]): ReadonlySet<string> {
  const next = new Set(state.deleted);
  for (const id of ids) next.add(id);
  return next;
}

export function applyEvent(state: BoardState, event: BoardEvent): BoardState {
  switch (event.type) {
    case "board.updated":
      return { ...state, board: event.board };
    case "board.deleted":
      return { ...state, gone: true };
    case "column.upserted":
      if (state.deleted.has(event.column.id)) return state;
      return {
        ...state,
        columns: upsertVersioned(state.columns, event.column),
      };
    case "column.deleted": {
      const removedCards = state.cards.filter((card) => card.columnId === event.columnId).map((card) => card.id);
      return {
        ...state,
        columns: state.columns.filter((column) => column.id !== event.columnId),
        cards: state.cards.filter((card) => card.columnId !== event.columnId),
        deleted: withDeleted(state, event.columnId, ...removedCards),
      };
    }
    case "card.upserted":
      if (state.deleted.has(event.card.id) || state.deleted.has(event.card.columnId)) return state;
      return { ...state, cards: upsertVersioned(state.cards, event.card) };
    case "card.deleted":
      return {
        ...state,
        cards: state.cards.filter((card) => card.id !== event.cardId),
        deleted: withDeleted(state, event.cardId),
      };
    case "label.upserted":
      return { ...state, labels: upsertById(state.labels, event.label) };
    case "label.deleted":
      return {
        ...state,
        labels: state.labels.filter((label) => label.id !== event.labelId),
        cards: state.cards.map((card) =>
          card.labelIds.includes(event.labelId)
            ? {
                ...card,
                labelIds: card.labelIds.filter((id) => id !== event.labelId),
              }
            : card,
        ),
      };
    case "members.changed":
      return { ...state, members: event.members };
  }
}

/** Optimistic edits bypass version checks: they are local and newest by definition. */
export function patchCard(state: BoardState, cardId: string, patch: Partial<CardSummary>): BoardState {
  return {
    ...state,
    cards: state.cards.map((card) => (card.id === cardId ? { ...card, ...patch } : card)),
  };
}

export function patchColumn(state: BoardState, columnId: string, patch: Partial<ColumnDTO>): BoardState {
  return {
    ...state,
    columns: state.columns.map((column) => (column.id === columnId ? { ...column, ...patch } : column)),
  };
}

export function orderedColumns(state: Pick<BoardState, "columns">): ColumnDTO[] {
  return sortByPosition(state.columns);
}

export function cardsByColumn(state: Pick<BoardState, "cards" | "columns">): Map<string, CardSummary[]> {
  const map = new Map<string, CardSummary[]>(state.columns.map((column) => [column.id, []]));
  for (const card of sortByPosition(state.cards)) map.get(card.columnId)?.push(card);
  return map;
}
