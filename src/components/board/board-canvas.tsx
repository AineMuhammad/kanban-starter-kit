"use client";

import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  getFirstCollision,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import type { CardSummary, ColumnDTO, LabelDTO, MemberDTO } from "@/lib/board/types";
import { placementFromIndex } from "@/lib/ordering";
import { BoardColumn, ColumnComposer } from "./board-column";
import { CardTileOverlay } from "./card-tile";
import { useBoardActions } from "./store";

type Items = Record<string, string[]>;

type CanvasProps = {
  columns: ColumnDTO[];
  /** Visible (filtered) cards per column, in order. */
  visible: Map<string, CardSummary[]>;
  totals: Map<string, number>;
  cards: CardSummary[];
  labels: LabelDTO[];
  members: MemberDTO[];
  canEdit: boolean;
  filtering: boolean;
  onOpenCard: (id: string) => void;
};

export function BoardCanvas({
  columns,
  visible,
  totals,
  cards,
  labels,
  members,
  canEdit,
  filtering,
  onOpenCard,
}: CanvasProps) {
  const actions = useBoardActions();
  const baseItems = useMemo<Items>(
    () =>
      Object.fromEntries(columns.map((column) => [column.id, (visible.get(column.id) ?? []).map((card) => card.id)])),
    [columns, visible],
  );
  const [dragItems, setDragItems] = useState<Items | null>(null);
  const [columnOrder, setColumnOrder] = useState<string[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const items = dragItems ?? baseItems;
  const order = columnOrder ?? columns.map((column) => column.id);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  // A stable id keeps dnd-kit's generated aria attributes identical on server and client.
  const dndId = useId();

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space", "Enter"],
      },
    }),
  );

  const findColumn = useCallback(
    (id: UniqueIdentifier | undefined) => {
      if (id == null) return null;
      const key = String(id);
      if (key in items) return key;
      return Object.keys(items).find((columnId) => items[columnId].includes(key)) ?? null;
    },
    [items],
  );

  /**
   * Columns only collide with columns. Cards first look at what's under the
   * pointer; when that's a column, they snap to its closest card so dropping
   * anywhere in a column works, including empty ones.
   */
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      if (args.active.data.current?.type === "column") {
        return closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === "column"),
        });
      }
      // Keyboard drags have no pointer; corner distance gives natural arrow-key movement.
      if (!args.pointerCoordinates) return closestCorners(args);
      const pointer = pointerWithin(args);
      const hits = pointer.length > 0 ? pointer : rectIntersection(args);
      let overId = getFirstCollision(hits, "id");
      if (overId != null) {
        const columnItems = items[String(overId)];
        if (columnItems && columnItems.length > 0) {
          overId =
            closestCenter({
              ...args,
              droppableContainers: args.droppableContainers.filter(
                (c) => c.id !== overId && columnItems.includes(String(c.id)),
              ),
            })[0]?.id ?? overId;
        }
        lastOverId.current = overId;
        return [{ id: overId }];
      }
      return lastOverId.current ? [{ id: lastOverId.current }] : [];
    },
    [items],
  );

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    if (active.data.current?.type === "column") setColumnOrder(columns.map((column) => column.id));
    else setDragItems(baseItems);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (active.data.current?.type !== "card" || !over) return;
    const from = findColumn(active.id);
    const to = findColumn(over.id);
    if (!from || !to || from === to) return;
    setDragItems((previous) => {
      const current = previous ?? baseItems;
      const target = current[to].filter((id) => id !== active.id);
      let index = target.length;
      const overIndex = target.indexOf(String(over.id));
      if (overIndex !== -1) {
        const translated = active.rect.current.translated;
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
        index = overIndex + (below ? 1 : 0);
      }
      target.splice(index, 0, String(active.id));
      return {
        ...current,
        [from]: current[from].filter((id) => id !== active.id),
        [to]: target,
      };
    });
  };

  const reset = () => {
    setDragItems(null);
    setColumnOrder(null);
    setActiveId(null);
    lastOverId.current = null;
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    if (!over) return reset();

    if (active.data.current?.type === "column") {
      const next = arrayMove(order, order.indexOf(id), order.indexOf(String(over.id)));
      const index = next.indexOf(id);
      const rest = next.filter((x) => x !== id);
      if (next.join() !== columns.map((c) => c.id).join()) void actions.moveColumn(id, placementFromIndex(rest, index));
      return reset();
    }

    const columnId = findColumn(id);
    if (!columnId) return reset();
    let list = items[columnId];
    const overIndex = list.indexOf(String(over.id));
    if (overIndex !== -1 && String(over.id) !== id) list = arrayMove(list, list.indexOf(id), overIndex);
    const index = list.indexOf(id);
    const rest = list.filter((x) => x !== id);
    const placement = placementFromIndex(rest, index);

    const original = cards.find((card) => card.id === id);
    const before = baseItems[original?.columnId ?? ""] ?? [];
    const unchanged = original?.columnId === columnId && before.join() === list.join();
    // Update the store before clearing the drag state so the card never flickers back.
    if (!unchanged) void actions.moveCard(id, columnId, placement);
    reset();
  };

  const columnName = (id: string | null) => columns.find((c) => c.id === id)?.name ?? "column";
  const cardTitle = (id: UniqueIdentifier) => cards.find((c) => c.id === id)?.title ?? columnName(String(id));
  const describe = (activeKey: UniqueIdentifier, overKey: UniqueIdentifier | undefined) => {
    if (overKey == null) return `${cardTitle(activeKey)} is no longer over a droppable area.`;
    const column = findColumn(overKey);
    if (String(activeKey) in items)
      return `Column ${cardTitle(activeKey)} is at position ${order.indexOf(String(overKey)) + 1} of ${order.length}.`;
    const list = column ? items[column] : [];
    return `${cardTitle(activeKey)} is in ${columnName(column)}, position ${Math.max(list.indexOf(String(activeKey)), 0) + 1} of ${list.length}.`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${cardTitle(active.id)}. Use arrow keys to move, Space to drop, Escape to cancel.`,
    onDragOver: ({ active, over }) => describe(active.id, over?.id),
    onDragEnd: ({ active, over }) =>
      over ? `Dropped. ${describe(active.id, over.id)}` : `${cardTitle(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${cardTitle(active.id)} was cancelled. It is back where it started.`,
  };

  const activeCard = activeId ? cards.find((card) => card.id === activeId) : undefined;
  const activeColumn = activeId ? columns.find((column) => column.id === activeId) : undefined;
  const orderedColumns = order
    .map((id) => columns.find((column) => column.id === id))
    .filter((c): c is ColumnDTO => Boolean(c));
  const cardsById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To pick up a card or column, press Space. Use the arrow keys to move it, Space to drop it, or Escape to cancel. Press Enter to open a card.",
        },
      }}
    >
      <div className="scrollbar-thin flex h-full snap-x snap-mandatory items-start gap-3 overflow-x-auto px-3 pb-4 pt-1 sm:snap-none sm:px-5">
        <SortableContext items={order} strategy={horizontalListSortingStrategy}>
          {orderedColumns.map((column) => (
            <BoardColumn
              key={column.id}
              column={column}
              cards={(items[column.id] ?? [])
                .map((id) => cardsById.get(id))
                .filter((c): c is CardSummary => Boolean(c))}
              totalCount={totals.get(column.id) ?? 0}
              labels={labels}
              members={members}
              canEdit={canEdit}
              filtering={filtering}
              onOpenCard={onOpenCard}
            />
          ))}
        </SortableContext>
        {canEdit ? <ColumnComposer /> : null}
        <span className="w-px shrink-0" aria-hidden />
      </div>
      <DragOverlay
        dropAnimation={{
          duration: 180,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        {activeCard ? <CardTileOverlay card={activeCard} labels={labels} members={members} /> : null}
        {activeColumn ? (
          <div className="w-[288px] rotate-1 rounded-xl bg-column px-3.5 py-3 text-[13px] font-semibold shadow-lift">
            {activeColumn.name}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
