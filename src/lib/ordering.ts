import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";

/**
 * Fractional indexing: every card and column stores a string key, and siblings
 * are ordered by plain byte comparison of those keys. Moving an item rewrites
 * only that item's key, so concurrent moves of different items never touch
 * the same row.
 */

export type Positioned = { id: string; position: string };

/**
 * Where an item should land, expressed relative to its neighbours rather than
 * as an index. Intent survives concurrent edits: "after card A" still means
 * after A even if other cards were inserted or moved in the meantime.
 */
export type Placement = {
  /** The item that should come directly before. `null` means "at the top". */
  afterId?: string | null;
  /** The item that should come directly after. `null` means "at the bottom". */
  beforeId?: string | null;
};

/** Keys longer than this trigger a rebalance of the whole list. */
export const MAX_KEY_LENGTH = 32;

export function comparePositions(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortByPosition<T extends Positioned>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => comparePositions(a.position, b.position) || comparePositions(a.id, b.id));
}

export function keyBetween(before: string | null, after: string | null): string {
  return generateKeyBetween(before, after);
}

/** Index in `siblings` at which the placed item will be inserted. */
export function resolveInsertIndex(siblings: readonly Positioned[], placement: Placement): number {
  const { afterId, beforeId } = placement;
  if (afterId) {
    const index = siblings.findIndex((item) => item.id === afterId);
    if (index !== -1) return index + 1;
  }
  if (beforeId) {
    const index = siblings.findIndex((item) => item.id === beforeId);
    if (index !== -1) return index;
  }
  // Anchors are gone (moved or deleted concurrently): honour the remaining intent.
  if (afterId === null && beforeId !== null) return 0;
  return siblings.length;
}

export type PlacementResult = {
  position: string;
  /** Present when keys grew too long and every sibling was given a fresh key. */
  rebalanced?: Positioned[];
};

/**
 * Computes the key for an item placed among `siblings` (sorted, excluding the
 * item itself). The key is always strictly between its actual neighbours, so
 * it can never collide with an existing sibling.
 */
export function placeAmong(siblings: readonly Positioned[], placement: Placement, movingId: string): PlacementResult {
  const index = resolveInsertIndex(siblings, placement);
  const before = siblings[index - 1]?.position ?? null;
  const after = siblings[index]?.position ?? null;
  const position = keyBetween(before, after);
  if (position.length <= MAX_KEY_LENGTH) return { position };

  const ids = siblings.map((item) => item.id);
  ids.splice(index, 0, movingId);
  const keys = generateNKeysBetween(null, null, ids.length);
  return {
    position: keys[index],
    rebalanced: ids.map((id, i) => ({ id, position: keys[i] })).filter((item) => item.id !== movingId),
  };
}

/** Converts a drop index in a visible list into neighbour-based placement. */
export function placementFromIndex(orderedIds: readonly string[], index: number): Required<Placement> {
  return {
    afterId: index > 0 ? orderedIds[index - 1] : null,
    beforeId: index < orderedIds.length ? orderedIds[index] : null,
  };
}
