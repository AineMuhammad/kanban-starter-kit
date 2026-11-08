"use client";

import { AlignLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { Markdown } from "../markdown";

export function Description({
  value,
  canEdit,
  onSave,
}: {
  value: string;
  canEdit: boolean;
  onSave: (value: string) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    await onSave(draft);
    setSaving(false);
    setDraft(null);
  };

  return (
    <section aria-labelledby="description-heading">
      <div className="mb-2 flex items-center gap-2">
        <AlignLeft className="size-4 text-muted-foreground" aria-hidden />
        <h3 id="description-heading" className="text-[13px] font-semibold">
          Description
        </h3>
        {canEdit && draft === null && value ? (
          <Button variant="ghost" size="sm" className="ml-auto h-7" onClick={() => setDraft(value)}>
            Edit
          </Button>
        ) : null}
      </div>

      {draft !== null ? (
        <div className="overflow-hidden rounded-lg border border-border focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
          <div
            className="flex items-center gap-1 border-b border-border bg-surface-muted px-1.5 py-1"
            role="tablist"
            aria-label="Description editor"
          >
            {(["write", "preview"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "rounded px-2 py-1 text-xs font-medium capitalize text-muted-foreground",
                  tab === key && "bg-surface text-foreground shadow-xs",
                )}
              >
                {key}
              </button>
            ))}
            <span className="ml-auto pr-1 text-[11px] text-subtle-foreground">Markdown supported</span>
          </div>
          {tab === "write" ? (
            <Textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
                if (e.key === "Escape") {
                  setDraft(null);
                }
              }}
              aria-label="Description"
              placeholder="Add more detail… **bold**, _italic_, - [ ] tasks, `code`"
              className="min-h-40 rounded-none border-0 font-mono text-[13px] shadow-none focus-visible:ring-0"
              maxLength={20000}
            />
          ) : (
            <div className="min-h-40 px-3 py-2">
              {draft.trim() ? (
                <Markdown>{draft}</Markdown>
              ) : (
                <p className="text-sm text-subtle-foreground">Nothing to preview</p>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 border-t border-border bg-surface-muted/60 px-2 py-2">
            <Button size="sm" onClick={() => void save()} loading={saving}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <span className="ml-auto hidden text-[11px] text-subtle-foreground sm:inline">⌘/Ctrl + Enter to save</span>
          </div>
        </div>
      ) : value ? (
        <Markdown className="rounded-lg px-1">{value}</Markdown>
      ) : canEdit ? (
        <button
          type="button"
          onClick={() => setDraft("")}
          className="w-full rounded-lg border border-dashed border-border-strong px-3 py-4 text-left text-sm text-subtle-foreground transition-colors hover:border-ring hover:text-muted-foreground"
        >
          Add a more detailed description…
        </button>
      ) : (
        <p className="text-sm text-subtle-foreground">No description.</p>
      )}
    </section>
  );
}
