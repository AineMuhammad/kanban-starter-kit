"use client";

import { CheckSquare, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CardDetail, ChecklistItemDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { keyBetween } from "@/lib/ordering";
import type { ActionResult } from "@/lib/result";
import { addChecklistItem, deleteChecklistItem, updateChecklistItem } from "@/server/actions/board";

type Patch = (fn: (detail: CardDetail) => CardDetail) => void;

const setItems = (fn: (items: ChecklistItemDTO[]) => ChecklistItemDTO[]) => (detail: CardDetail) => ({
  ...detail,
  checklist: fn(detail.checklist),
});

export function Checklist({
  cardId,
  items,
  canEdit,
  patch,
}: {
  cardId: string;
  items: ChecklistItemDTO[];
  canEdit: boolean;
  patch: Patch;
}) {
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const done = items.filter((item) => item.done).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;

  /** Optimistic local edit with rollback to the previous list on failure. */
  const run = async (
    optimistic: (items: ChecklistItemDTO[]) => ChecklistItemDTO[],
    action: () => Promise<ActionResult<unknown>>,
  ) => {
    let previous: ChecklistItemDTO[] = [];
    patch((detail) => {
      previous = detail.checklist;
      return setItems(optimistic)(detail);
    });
    const result = await action();
    if (!result.ok) {
      patch(setItems(() => previous));
      toast.error(result.error);
    }
  };

  const add = () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    const temp: ChecklistItemDTO = {
      id: `temp-${crypto.randomUUID()}`,
      text: value,
      done: false,
      position: keyBetween(items.at(-1)?.position ?? null, null),
    };
    void run(
      (list) => [...list, temp],
      () => addChecklistItem({ cardId, text: value }),
    );
  };

  if (items.length === 0 && !canEdit) return null;

  return (
    <section aria-labelledby="checklist-heading">
      <div className="mb-2 flex items-center gap-2">
        <CheckSquare className="size-4 text-muted-foreground" aria-hidden />
        <h3 id="checklist-heading" className="text-[13px] font-semibold">
          Checklist
        </h3>
        {items.length > 0 ? (
          <span className="text-xs tabular-nums text-muted-foreground">
            {done}/{items.length}
          </span>
        ) : null}
      </div>
      {items.length > 0 ? (
        <div
          className="mb-2 h-1.5 overflow-hidden rounded-full bg-surface-hover"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Checklist progress"
        >
          <div
            className={cn("h-full rounded-full transition-all", percent === 100 ? "bg-success" : "bg-primary")}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="group flex items-center gap-2.5 rounded-md px-1.5 py-1 hover:bg-surface-muted">
            <input
              type="checkbox"
              checked={item.done}
              disabled={!canEdit || item.id.startsWith("temp-")}
              aria-label={item.text}
              className="size-4 shrink-0 rounded accent-[var(--primary)]"
              onChange={(e) => {
                const value = e.currentTarget.checked;
                void run(
                  (list) => list.map((x) => (x.id === item.id ? { ...x, done: value } : x)),
                  () => updateChecklistItem({ itemId: item.id, done: value }),
                );
              }}
            />
            <span
              className={cn(
                "min-w-0 flex-1 text-sm [overflow-wrap:anywhere]",
                item.done && "text-muted-foreground line-through",
              )}
            >
              {item.text}
            </span>
            {canEdit && !item.id.startsWith("temp-") ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${item.text}`}
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                onClick={() =>
                  void run(
                    (list) => list.filter((x) => x.id !== item.id),
                    () => deleteChecklistItem(item.id),
                  )
                }
              >
                <X />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        adding ? (
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAdding(false);
                }
              }}
              placeholder="Add an item"
              aria-label="New checklist item"
              maxLength={300}
              className="h-8"
            />
            <Button type="submit" size="sm" disabled={!text.trim()}>
              Add
            </Button>
          </form>
        ) : (
          <Button variant="ghost" size="sm" className="mt-1" onClick={() => setAdding(true)}>
            <Plus /> Add item
          </Button>
        )
      ) : null}
    </section>
  );
}
