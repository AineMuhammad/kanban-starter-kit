"use client";

import { format } from "date-fns";
import { Activity, CalendarClock, Columns3, MessageSquare, Plus, Tag, Trash2, Users } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/states";
import { orderedColumns } from "@/lib/board/state";
import type { CardSummary, LabelDTO, MemberDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { DueBadge } from "../due-badge";
import { LabelChip } from "../label-chip";
import { useBoardActions, useBoardState, useBoardStore } from "../store";
import { ActivityList } from "./activity";
import { Checklist } from "./checklist";
import { Comments } from "./comments";
import { Description } from "./description";
import { AssigneePicker, DueDatePicker, LabelPicker } from "./pickers";
import { useCardDetail } from "./use-card-detail";

function MetaBlock({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">
        {icon}
        {label}
      </p>
      <div className="flex min-h-7 flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

const addButton =
  "inline-grid size-7 place-items-center rounded-full border border-dashed border-border-strong text-muted-foreground transition-colors hover:border-ring hover:text-foreground";

function TitleEditor({ card, canEdit }: { card: CardSummary; canEdit: boolean }) {
  const actions = useBoardActions();
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  // The dialog's (visually hidden) title is the heading, so this is presentational.
  if (!canEdit)
    return (
      <p className="text-lg font-semibold leading-snug [overflow-wrap:anywhere]" aria-hidden>
        {card.title}
      </p>
    );

  const save = () => {
    const title = cancelled.current ? undefined : draft?.trim();
    cancelled.current = false;
    setDraft(null);
    if (title && title !== card.title) void actions.updateCard(card.id, { title });
  };
  return (
    <textarea
      value={draft ?? card.title}
      onFocus={() => setDraft(card.title)}
      onChange={(e) => setDraft(e.target.value.replace(/\n/g, ""))}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      aria-label="Card title"
      maxLength={200}
      rows={1}
      className="field-sizing-content -mx-1.5 w-[calc(100%+12px)] resize-none rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-lg font-semibold leading-snug outline-none hover:bg-surface-muted focus:border-ring focus:bg-surface focus:ring-3 focus:ring-ring/20"
    />
  );
}

function CardMeta({
  card,
  members,
  labels,
  canEdit,
}: {
  card: CardSummary;
  members: MemberDTO[];
  labels: LabelDTO[];
  canEdit: boolean;
}) {
  const actions = useBoardActions();
  const assignees = card.assigneeIds
    .map((id) => members.find((m) => m.id === id))
    .filter((m): m is MemberDTO => Boolean(m));
  const cardLabels = card.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter((l): l is LabelDTO => Boolean(l));

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <MetaBlock label="Assignees" icon={<Users className="size-3" aria-hidden />}>
        {assignees.map((member) => (
          <Avatar key={member.id} person={member} size="md" className="ring-0" />
        ))}
        {canEdit ? (
          <AssigneePicker
            members={members}
            selected={card.assigneeIds}
            onChange={(ids) => void actions.setAssignees(card.id, ids)}
          >
            <button type="button" className={addButton} aria-label="Edit assignees">
              <Plus className="size-3.5" />
            </button>
          </AssigneePicker>
        ) : assignees.length === 0 ? (
          <span className="text-[13px] text-subtle-foreground">Nobody</span>
        ) : null}
      </MetaBlock>
      <MetaBlock label="Labels" icon={<Tag className="size-3" aria-hidden />}>
        {cardLabels.map((label) => (
          <LabelChip key={label.id} label={label} />
        ))}
        {canEdit ? (
          <LabelPicker
            labels={labels}
            selected={card.labelIds}
            onChange={(ids) => void actions.setLabels(card.id, ids)}
          >
            <button type="button" className={addButton} aria-label="Edit labels">
              <Plus className="size-3.5" />
            </button>
          </LabelPicker>
        ) : cardLabels.length === 0 ? (
          <span className="text-[13px] text-subtle-foreground">None</span>
        ) : null}
      </MetaBlock>
      <MetaBlock label="Due date" icon={<CalendarClock className="size-3" aria-hidden />}>
        {canEdit ? (
          <DueDatePicker value={card.dueDate} onChange={(dueDate) => void actions.updateCard(card.id, { dueDate })}>
            {card.dueDate ? (
              <button type="button" className="rounded-md hover:opacity-80" aria-label="Change due date">
                <DueBadge dueDate={card.dueDate} className="h-7 px-2 text-xs" />
              </button>
            ) : (
              <Button variant="secondary" size="sm" className="h-7 shadow-none">
                Set date
              </Button>
            )}
          </DueDatePicker>
        ) : card.dueDate ? (
          <DueBadge dueDate={card.dueDate} className="h-7 px-2 text-xs" />
        ) : (
          <span className="text-[13px] text-subtle-foreground">None</span>
        )}
      </MetaBlock>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading card details">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

export function CardDialog({ cardId, onClose }: { cardId: string; onClose: () => void }) {
  const store = useBoardStore();
  const state = useBoardState();
  const actions = useBoardActions();
  const card = state.cards.find((c) => c.id === cardId);
  const columns = useMemo(() => orderedColumns(state), [state]);
  const { state: detailState, reload, patch } = useCardDetail(cardId, card?.version);
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canEdit = store.can("board:edit-content");
  const column = columns.find((c) => c.id === card?.columnId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={card?.title ?? "Card"}
        hideTitle
        size="xl"
        className="max-h-[min(94dvh,960px)]"
        data-testid="card-dialog"
        // Focus the dialog itself rather than jumping into the title field.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        // Escape inside a text field cancels that edit; a second Escape closes the dialog.
        onEscapeKeyDown={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest("input, textarea, select")) {
            event.preventDefault();
            // Let the field's own Escape handling run first.
            requestAnimationFrame(() => target.blur());
          }
        }}
      >
        {!card ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold">This card no longer exists</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Someone may have deleted it, or it was moved to another board.
            </p>
            <Button variant="secondary" className="mt-5" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-col overflow-y-auto md:flex-row">
            <div className="min-w-0 flex-1 space-y-6 p-5 pt-4 sm:p-6 sm:pt-5">
              <div className="pr-8">
                <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Columns3 className="size-3.5" aria-hidden /> in{" "}
                  <span className="font-medium text-foreground">{column?.name}</span>
                </p>
                <TitleEditor key={card.id} card={card} canEdit={canEdit} />
              </div>
              <CardMeta card={card} members={state.members} labels={state.labels} canEdit={canEdit} />

              {detailState.status === "loading" ? <DetailSkeleton /> : null}
              {detailState.status === "error" ? (
                <div
                  role="alert"
                  className="rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground"
                >
                  {detailState.message}{" "}
                  <button type="button" className="font-medium underline" onClick={() => void reload()}>
                    Try again
                  </button>
                </div>
              ) : null}
              {detailState.status === "ready" ? (
                <>
                  <Description
                    value={detailState.detail.card.description}
                    canEdit={canEdit}
                    onSave={async (description) => {
                      patch((d) => ({
                        ...d,
                        card: { ...d.card, description },
                      }));
                      await actions.updateCard(card.id, { description });
                    }}
                  />
                  <Checklist cardId={card.id} items={detailState.detail.checklist} canEdit={canEdit} patch={patch} />
                  <section>
                    <div className="mb-4 flex gap-1 border-b border-border" role="tablist" aria-label="Card discussion">
                      {(
                        [
                          ["comments", "Comments", MessageSquare, detailState.detail.comments.length],
                          ["activity", "Activity", Activity, null],
                        ] as const
                      ).map(([key, label, Icon, count]) => (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          id={`tab-${key}`}
                          aria-selected={tab === key}
                          aria-controls={`panel-${key}`}
                          onClick={() => setTab(key)}
                          className={cn(
                            "-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-2 pb-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
                            tab === key && "border-primary text-foreground",
                          )}
                        >
                          <Icon className="size-3.5" aria-hidden />
                          {label}
                          {count ? (
                            <span className="rounded-full bg-surface-hover px-1.5 text-[11px]">{count}</span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                    <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                      {tab === "comments" ? (
                        <Comments cardId={card.id} comments={detailState.detail.comments} patch={patch} />
                      ) : (
                        <ActivityList activity={detailState.detail.activity} />
                      )}
                    </div>
                  </section>
                </>
              ) : null}
            </div>

            <aside className="space-y-5 border-t border-border bg-surface-muted/40 p-5 md:w-60 md:shrink-0 md:border-l md:border-t-0 md:pt-14">
              {canEdit ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="move-card"
                    className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground"
                  >
                    Move to
                  </label>
                  <select
                    id="move-card"
                    value={card.columnId}
                    onChange={(e) =>
                      void actions.moveCard(card.id, e.target.value, {
                        beforeId: null,
                      })
                    }
                    className="h-9 w-full rounded-md border border-border bg-surface px-2 text-sm shadow-xs hover:border-border-strong focus-visible:border-ring"
                  >
                    {columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {detailState.status === "ready" ? (
                <dl className="space-y-3 text-[13px]">
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">Created</dt>
                    <dd className="mt-0.5 text-muted-foreground">
                      {format(new Date(detailState.detail.card.createdAt), "MMM d, yyyy")}
                      {detailState.detail.card.createdBy ? ` by ${detailState.detail.card.createdBy}` : ""}
                    </dd>
                  </div>
                </dl>
              ) : null}
              {canEdit ? (
                <Button
                  variant="danger-ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 /> Delete card
                </Button>
              ) : null}
            </aside>
          </div>
        )}
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete this card?"
          description="The card, its checklist, comments and history will be permanently deleted."
          confirmLabel="Delete card"
          onConfirm={async () => {
            onClose();
            await actions.deleteCard(cardId);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
