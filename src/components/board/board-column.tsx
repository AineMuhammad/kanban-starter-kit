"use client";

import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import type { CardSummary, ColumnDTO, LabelDTO, MemberDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { CardTile } from "./card-tile";
import { useBoardActions } from "./store";

type ColumnProps = {
  column: ColumnDTO;
  cards: CardSummary[];
  /** Cards in the column before filters, for the count. */
  totalCount: number;
  labels: LabelDTO[];
  members: MemberDTO[];
  canEdit: boolean;
  filtering: boolean;
  onOpenCard: (id: string) => void;
};

export const columnWidth = "w-[min(85vw,288px)]";

export function BoardColumn({
  column,
  cards,
  totalCount,
  labels,
  members,
  canEdit,
  filtering,
  onOpenCard,
}: ColumnProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    data: { type: "column" },
    disabled: !canEdit,
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };
  const [renaming, setRenaming] = useState(false);

  return (
    <section
      ref={setNodeRef}
      style={style}
      aria-label={column.name}
      data-testid="column"
      data-column-id={column.id}
      className={cn(
        columnWidth,
        "flex max-h-full shrink-0 snap-start flex-col rounded-xl bg-column",
        isDragging && "opacity-50 ring-2 ring-ring/30",
      )}
    >
      {/* The whole header drags with a pointer; the grip button is the keyboard handle. */}
      <header
        ref={setActivatorNodeRef}
        {...(canEdit && !renaming ? listeners : {})}
        className={cn(
          "group/header flex items-center gap-1 px-2 pb-1 pt-2",
          canEdit && !renaming && "cursor-grab active:cursor-grabbing",
        )}
      >
        {renaming ? (
          <RenameColumn column={column} onDone={() => setRenaming(false)} />
        ) : (
          <>
            {canEdit ? (
              <button
                type="button"
                {...attributes}
                aria-roledescription="draggable column"
                aria-label={`Reorder column ${column.name}`}
                className="-mr-1 grid h-6 w-4 cursor-grab place-items-center rounded text-subtle-foreground opacity-0 transition-opacity group-hover/header:opacity-100 focus-visible:opacity-100"
              >
                <GripVertical className="size-3.5" aria-hidden />
              </button>
            ) : null}
            <h2 className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1 text-[13px] font-semibold">
              <span className="truncate">{column.name}</span>
              <span className="rounded-full bg-surface-hover px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                {filtering ? `${cards.length}/${totalCount}` : totalCount}
              </span>
            </h2>
          </>
        )}
        {canEdit && !renaming ? (
          <ColumnMenu column={column} cardCount={totalCount} onRename={() => setRenaming(true)} />
        ) : null}
      </header>

      <div className="scrollbar-thin flex min-h-10 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 pt-1">
        <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <CardTile
              key={card.id}
              card={card}
              labels={labels}
              members={members}
              canEdit={canEdit}
              onOpen={onOpenCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong/70 px-3 py-5 text-center text-xs text-subtle-foreground">
            {filtering && totalCount > 0 ? "No matching cards" : canEdit ? "Drop cards here" : "No cards"}
          </p>
        ) : null}
      </div>

      {canEdit ? <CardComposer columnId={column.id} /> : null}
    </section>
  );
}

function RenameColumn({ column, onDone }: { column: ColumnDTO; onDone: () => void }) {
  const actions = useBoardActions();
  const save = (value: string) => {
    const name = value.trim();
    if (name && name !== column.name) void actions.renameColumn(column.id, name);
    onDone();
  };
  return (
    <Input
      autoFocus
      defaultValue={column.name}
      aria-label="Column name"
      maxLength={60}
      className="h-8 flex-1 font-semibold"
      onBlur={(e) => save(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") save(e.currentTarget.value);
        if (e.key === "Escape") onDone();
      }}
    />
  );
}

function ColumnMenu({ column, cardCount, onRename }: { column: ColumnDTO; cardCount: number; onRename: () => void }) {
  const actions = useBoardActions();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`${column.name} options`}>
            <MoreHorizontal />
          </Button>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem onSelect={onRename}>
            <Pencil /> Rename column
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger onSelect={() => setConfirming(true)}>
            <Trash2 /> Delete column
          </MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete “${column.name}”?`}
        description={
          cardCount > 0
            ? `This column and its ${cardCount} ${cardCount === 1 ? "card" : "cards"} will be permanently deleted.`
            : "This empty column will be permanently deleted."
        }
        confirmLabel="Delete column"
        onConfirm={() => actions.deleteColumn(column.id)}
      />
    </>
  );
}

function CardComposer({ columnId }: { columnId: string }) {
  const actions = useBoardActions();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  const submit = () => {
    const value = title.trim();
    if (!value) return;
    void actions.createCard(columnId, value);
    setTitle("");
    ref.current?.focus();
  };

  if (!open) {
    return (
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <Plus className="size-4" aria-hidden /> Add card
        </button>
      </div>
    );
  }

  return (
    <form
      className="space-y-2 px-2 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Textarea
        ref={ref}
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="What needs to be done?"
        aria-label="Card title"
        maxLength={200}
        rows={2}
        className="min-h-0 resize-none bg-surface text-[13px]"
      />
      <div className="flex items-center gap-1.5">
        <Button type="submit" size="sm" disabled={!title.trim()}>
          Add card
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => (setOpen(false), setTitle(""))}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function ColumnComposer() {
  const actions = useBoardActions();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          columnWidth,
          "flex h-11 shrink-0 snap-start items-center gap-2 rounded-xl border border-dashed border-border-strong px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:border-ring hover:bg-surface hover:text-foreground",
        )}
      >
        <Plus className="size-4" aria-hidden /> Add column
      </button>
    );
  }
  return (
    <form
      className={cn(columnWidth, "shrink-0 space-y-2 self-start rounded-xl bg-column p-2")}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        void actions.createColumn(name);
        setName("");
      }}
    >
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="Column name"
        aria-label="Column name"
        maxLength={60}
      />
      <div className="flex gap-1.5">
        <Button type="submit" size="sm" disabled={!name.trim()}>
          Add column
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => (setOpen(false), setName(""))}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
