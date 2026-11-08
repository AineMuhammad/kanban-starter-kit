"use client";

import { Ban } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { buttonClasses } from "@/components/ui/button";
import {
  applyFiltersToSearchParams,
  filtersFromSearchParams,
  isFiltering,
  matchesFilters,
  type CardFilters,
} from "@/lib/board/filters";
import { cardsByColumn, orderedColumns } from "@/lib/board/state";
import type { BoardSnapshot } from "@/lib/board/types";
import type { Role } from "@/lib/permissions";
import { BoardCanvas } from "./board-canvas";
import { BoardHeader } from "./board-header";
import { CardDialog } from "./card-dialog/card-dialog";
import { FilterBar } from "./filter-bar";
import { BoardProvider, BoardStore, useBoardState } from "./store";
import { useBoardStream } from "./use-board-stream";

type Props = {
  snapshot: BoardSnapshot;
  role: Role;
  userId: string;
  slug: string;
};

export function BoardView({ snapshot, role, userId, slug }: Props) {
  const [store] = useState(() => new BoardStore(snapshot, role, userId));
  return (
    <BoardProvider store={store}>
      <BoardScreen store={store} slug={slug} />
    </BoardProvider>
  );
}

/** Filters and the open card live in the URL so views can be shared and survive reloads. */
function useUrlState() {
  const searchParams = useSearchParams();
  const filters = useMemo(() => filtersFromSearchParams(new URLSearchParams(searchParams.toString())), [searchParams]);
  const openCardId = searchParams.get("card");

  const write = useCallback((params: URLSearchParams, push: boolean) => {
    const query = params.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
    if (push) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  const setFilters = useCallback(
    (next: CardFilters) => write(applyFiltersToSearchParams(new URLSearchParams(window.location.search), next), false),
    [write],
  );
  const setOpenCard = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(window.location.search);
      if (id) params.set("card", id);
      else params.delete("card");
      write(params, Boolean(id));
    },
    [write],
  );
  return { filters, setFilters, openCardId, setOpenCard };
}

// Filtering by due date depends on "today"; recompute when the date changes.
const subscribeToDay = (callback: () => void) => {
  const timer = setInterval(callback, 60_000);
  return () => clearInterval(timer);
};
const useToday = () =>
  useSyncExternalStore(
    subscribeToDay,
    () => new Date().toDateString(),
    () => "",
  );

function BoardScreen({ store, slug }: { store: BoardStore; slug: string }) {
  const state = useBoardState();
  const status = useBoardStream(store);
  const { filters, setFilters, openCardId, setOpenCard } = useUrlState();
  const today = useToday();
  const canEdit = store.can("board:edit-content");

  const columns = useMemo(() => orderedColumns(state), [state]);
  const byColumn = useMemo(() => cardsByColumn(state), [state]);
  const filtering = isFiltering(filters);
  const visible = useMemo(() => {
    if (!filtering) return byColumn;
    const now = today ? new Date() : new Date(0);
    return new Map(
      [...byColumn].map(([id, cards]) => [id, cards.filter((card) => matchesFilters(card, filters, now))]),
    );
  }, [byColumn, filters, filtering, today]);
  const totals = useMemo(() => new Map([...byColumn].map(([id, cards]) => [id, cards.length])), [byColumn]);
  const shown = [...visible.values()].reduce((sum, cards) => sum + cards.length, 0);

  if (state.gone) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div role="alert" className="max-w-sm text-center">
          <span className="mx-auto mb-4 grid size-11 place-items-center rounded-xl border border-border bg-surface shadow-xs">
            <Ban className="size-5 text-muted-foreground" aria-hidden />
          </span>
          <h1 className="text-base font-semibold">This board is no longer available</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            It was deleted, or your access to this workspace changed.
          </p>
          <Link href={`/w/${slug}`} className={`${buttonClasses({ variant: "secondary" })} mt-6`}>
            Back to boards
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col">
      <BoardHeader status={status} slug={slug} />
      <FilterBar
        filters={filters}
        onChange={setFilters}
        members={state.members}
        labels={state.labels}
        shown={shown}
        total={state.cards.length}
      />
      <div className="min-h-0 flex-1">
        <BoardCanvas
          columns={columns}
          visible={visible}
          totals={totals}
          cards={state.cards}
          labels={state.labels}
          members={state.members}
          canEdit={canEdit}
          filtering={filtering}
          onOpenCard={setOpenCard}
        />
      </div>
      {openCardId ? <CardDialog cardId={openCardId} onClose={() => setOpenCard(null)} /> : null}
    </main>
  );
}
