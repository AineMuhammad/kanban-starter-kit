"use client";

import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { applyEvent, fromSnapshot, type BoardState } from "@/lib/board/state";
import type { BoardEvent, BoardSnapshot } from "@/lib/board/types";
import { can, type Permission, type Role } from "@/lib/permissions";
import type { ActionResult } from "@/lib/result";
import { boardActions } from "./actions";

type Touched = { cards?: string[]; columns?: string[]; labels?: string[] };

export type Mutation<T> = {
  /** Applied immediately; reverted if the server rejects the change. */
  optimistic?: (state: BoardState) => BoardState;
  /** Entities the optimistic update changes, so exactly those can be restored. */
  touched?: Touched;
  run: () => Promise<ActionResult<T>>;
  /** Server-confirmed entities to merge right away instead of waiting for the stream. */
  confirm?: (data: T) => BoardEvent[];
};

function pick<T extends { id: string }>(list: T[], ids: string[] = []) {
  return new Map(ids.map((id) => [id, list.find((item) => item.id === id)]));
}

function restore<T extends { id: string }>(list: T[], saved: Map<string, T | undefined>): T[] {
  let next = list.filter((item) => !saved.has(item.id) || saved.get(item.id));
  for (const [id, item] of saved) {
    if (!item) continue;
    next = next.some((x) => x.id === id) ? next.map((x) => (x.id === id ? item : x)) : [...next, item];
  }
  return next;
}

/**
 * Board state shared by every component on the board screen. Remote events and
 * local optimistic edits both flow through here; failures roll back the touched
 * entities and then resync from the server, so the UI never stays wrong.
 */
export class BoardStore {
  private state: BoardState;
  private listeners = new Set<() => void>();

  constructor(
    snapshot: BoardSnapshot,
    readonly role: Role,
    readonly userId: string,
  ) {
    this.state = fromSnapshot(snapshot);
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  can = (permission: Permission) => can(this.role, permission);

  private set(next: BoardState) {
    if (next === this.state) return;
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  update(fn: (state: BoardState) => BoardState) {
    this.set(fn(this.state));
  }

  applyEvents(events: (BoardEvent & { id?: number })[]) {
    let next = this.state;
    for (const event of events) {
      next = applyEvent(next, event);
      if (event.id && event.id > next.cursor) next = { ...next, cursor: event.id };
    }
    this.set(next);
  }

  /** Replaces local state with the server's. Returns false if the board is no longer accessible. */
  async resync(): Promise<boolean> {
    const response = await fetch(`/api/boards/${this.state.board.id}/snapshot`, { cache: "no-store" }).catch(
      () => null,
    );
    if (!response) return true;
    if (response.status === 404 || response.status === 403 || response.status === 401) {
      this.set({ ...this.state, gone: true });
      return false;
    }
    if (!response.ok) return true;
    const snapshot = (await response.json()) as BoardSnapshot;
    this.set({
      ...fromSnapshot(snapshot),
      cursor: Math.max(snapshot.cursor, this.state.cursor),
    });
    return true;
  }

  async mutate<T>({ optimistic, touched = {}, run, confirm }: Mutation<T>): Promise<T | null> {
    const saved = {
      cards: pick(this.state.cards, touched.cards),
      columns: pick(this.state.columns, touched.columns),
      labels: pick(this.state.labels, touched.labels),
    };
    if (optimistic) this.set(optimistic(this.state));

    const result = await run().catch((): ActionResult<T> => ({
      ok: false,
      error: "Network error. Your change was not saved.",
      code: "INTERNAL",
    }));
    if (result.ok) {
      if (confirm) this.applyEvents(confirm(result.data));
      return result.data;
    }

    this.set({
      ...this.state,
      cards: restore(this.state.cards, saved.cards),
      columns: restore(this.state.columns, saved.columns),
      labels: restore(this.state.labels, saved.labels),
    });
    toast.error(result.error);
    void this.resync();
    return null;
  }
}

const BoardContext = createContext<BoardStore | null>(null);

export function BoardProvider({ store, children }: { store: BoardStore; children: ReactNode }) {
  return <BoardContext value={store}>{children}</BoardContext>;
}

export function useBoardStore(): BoardStore {
  const store = use(BoardContext);
  if (!store) throw new Error("useBoardStore must be used inside <BoardProvider>");
  return store;
}

export function useBoardState(): BoardState {
  const store = useBoardStore();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useBoardActions() {
  const store = useBoardStore();
  return useMemo(() => boardActions(store), [store]);
}
