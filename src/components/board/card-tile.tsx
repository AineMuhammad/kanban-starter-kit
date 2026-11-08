"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlignLeft, CheckSquare, MessageSquare } from "lucide-react";
import { memo, type CSSProperties, type KeyboardEvent } from "react";
import { AvatarStack } from "@/components/ui/avatar";
import type { CardSummary, LabelDTO, MemberDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { DueBadge } from "./due-badge";
import { LabelChip } from "./label-chip";

type TileProps = {
  card: CardSummary;
  labels: LabelDTO[];
  members: MemberDTO[];
};

/** Pure presentation, also used for the drag overlay. */
export const CardTileContent = memo(function CardTileContent({ card, labels, members }: TileProps) {
  const cardLabels = card.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter((l): l is LabelDTO => Boolean(l));
  const assignees = card.assigneeIds
    .map((id) => members.find((m) => m.id === id))
    .filter((m): m is MemberDTO => Boolean(m));
  const { done, total } = card.checklist;
  const hasMeta = card.dueDate || total > 0 || card.commentCount > 0 || card.hasDescription || assignees.length > 0;

  return (
    <>
      {cardLabels.length > 0 ? (
        <div className="mb-2 flex flex-wrap gap-1">
          {cardLabels.map((label) => (
            <LabelChip key={label.id} label={label} size="xs" />
          ))}
        </div>
      ) : null}
      <p className="text-[13px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{card.title}</p>
      {hasMeta ? (
        <div className="mt-2.5 flex items-center gap-2.5 text-[11px] text-muted-foreground">
          {card.dueDate ? <DueBadge dueDate={card.dueDate} className="-ml-1" /> : null}
          {card.hasDescription ? <AlignLeft className="size-3.5" aria-label="Has description" /> : null}
          {total > 0 ? (
            <span className={cn("inline-flex items-center gap-1", done === total && "text-success-soft-foreground")}>
              <CheckSquare className="size-3.5" aria-hidden />
              <span>
                <span className="sr-only">Checklist </span>
                {done}/{total}
              </span>
            </span>
          ) : null}
          {card.commentCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3.5" aria-hidden />
              <span>
                {card.commentCount}
                <span className="sr-only"> comments</span>
              </span>
            </span>
          ) : null}
          {assignees.length > 0 ? (
            <span className="ml-auto">
              <AvatarStack people={assignees} size="xs" max={3} />
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
});

const tileClasses =
  "group/card relative block w-full rounded-lg border border-transparent bg-surface p-3 text-left shadow-card outline-none transition-[box-shadow,border-color] hover:border-border-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25";

export function CardTile({
  card,
  labels,
  members,
  canEdit,
  onOpen,
}: TileProps & { canEdit: boolean; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", columnId: card.columnId },
    disabled: !canEdit,
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Space picks the card up (dnd-kit); Enter opens it.
    if (event.key === "Enter" && !isDragging) {
      event.preventDefault();
      onOpen(card.id);
      return;
    }
    listeners?.onKeyDown?.(event);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(canEdit ? attributes : {})}
      {...listeners}
      onKeyDown={onKeyDown}
      role="button"
      tabIndex={0}
      aria-roledescription={canEdit ? "draggable card" : "card"}
      aria-label={card.title}
      data-testid="card"
      data-card-id={card.id}
      onClick={() => onOpen(card.id)}
      className={cn(
        tileClasses,
        isDragging && "border-dashed border-border-strong bg-surface-muted shadow-none [&>*]:opacity-0",
        canEdit && "touch-manipulation",
      )}
    >
      <CardTileContent card={card} labels={labels} members={members} />
    </div>
  );
}

/**
 * Drag preview. The outer box must match the card's size exactly, because
 * dnd-kit measures it for keyboard movement; only the inner layer is tilted.
 */
export function CardTileOverlay(props: TileProps) {
  return (
    <div className="h-full w-full cursor-grabbing">
      <div className={cn(tileClasses, "rotate-[1.5deg] border-border-strong shadow-lift")}>
        <CardTileContent {...props} />
      </div>
    </div>
  );
}
