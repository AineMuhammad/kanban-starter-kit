"use client";

import { Check, ChevronLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Avatar, displayName } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { toISODate } from "@/lib/board/filters";
import { labelColors, type LabelColor } from "@/lib/board/labels";
import type { LabelDTO, MemberDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { LabelChip } from "../label-chip";
import { useBoardActions } from "../store";

const optionRow =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] outline-none hover:bg-surface-hover focus-visible:bg-surface-hover";

function PickerHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-10 items-center gap-1 border-b border-border px-3 text-[13px] font-semibold">{children}</div>
  );
}

export function AssigneePicker({
  members,
  selected,
  onChange,
  children,
}: {
  members: MemberDTO[];
  selected: string[];
  onChange: (ids: string[]) => void;
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () => members.filter((m) => `${m.name ?? ""} ${m.email}`.toLowerCase().includes(query.toLowerCase())),
    [members, query],
  );
  return (
    <Popover onOpenChange={() => setQuery("")}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent aria-label="Assignees">
        <PickerHeader>Assignees</PickerHeader>
        <div className="p-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people"
            aria-label="Search people"
            className="h-8"
          />
        </div>
        <ul
          className="max-h-64 overflow-y-auto px-1 pb-1"
          role="listbox"
          aria-multiselectable
          aria-label="Workspace members"
        >
          {matches.map((member) => {
            const isSelected = selected.includes(member.id);
            return (
              <li key={member.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={optionRow}
                  onClick={() =>
                    onChange(isSelected ? selected.filter((id) => id !== member.id) : [...selected, member.id])
                  }
                >
                  <Avatar person={member} size="sm" className="ring-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{displayName(member)}</span>
                    {member.name ? (
                      <span className="block truncate text-[11px] text-muted-foreground">{member.email}</span>
                    ) : null}
                  </span>
                  {isSelected ? <Check className="size-4 text-primary" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
          {matches.length === 0 ? (
            <li className="px-2 py-3 text-center text-[13px] text-muted-foreground">No one matches “{query}”</li>
          ) : null}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function LabelForm({ initial, onDone }: { initial?: LabelDTO; onDone: () => void }) {
  const actions = useBoardActions();
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState<LabelColor>(initial?.color ?? "blue");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!name.trim()) return;
    setPending(true);
    if (initial) await actions.updateLabel(initial.id, name.trim(), color);
    else await actions.createLabel(name.trim(), color);
    setPending(false);
    onDone();
  };

  return (
    <form
      className="space-y-3 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-md bg-surface-muted p-3">
        <LabelChip label={{ name: name || "Label preview", color }} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="label-name">Name</Label>
        <Input
          id="label-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          autoFocus
          className="h-8"
        />
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-[13px] font-medium">Color</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {labelColors.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setColor(option)}
              aria-label={option}
              aria-pressed={color === option}
              className={cn(
                "grid h-7 place-items-center rounded-md ring-offset-2 ring-offset-surface",
                color === option && "ring-2 ring-ring",
              )}
              style={{ background: `var(--label-${option}-dot)` }}
            >
              {color === option ? <Check className="size-3.5 text-white" aria-hidden /> : null}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" loading={pending} disabled={!name.trim()}>
          {initial ? "Save" : "Create label"}
        </Button>
        {initial ? (
          <Button
            type="button"
            size="sm"
            variant="danger-ghost"
            className="ml-auto"
            onClick={async () => {
              await actions.deleteLabel(initial.id);
              onDone();
            }}
          >
            <Trash2 /> Delete
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function LabelPicker({
  labels,
  selected,
  onChange,
  children,
}: {
  labels: LabelDTO[];
  selected: string[];
  onChange: (ids: string[]) => void;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<{ kind: "list" } | { kind: "create" } | { kind: "edit"; label: LabelDTO }>({
    kind: "list",
  });
  return (
    <Popover onOpenChange={() => setMode({ kind: "list" })}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent aria-label="Labels">
        {mode.kind === "list" ? (
          <>
            <PickerHeader>Labels</PickerHeader>
            <ul className="max-h-64 overflow-y-auto p-1" aria-label="Board labels">
              {labels.map((label) => {
                const isSelected = selected.includes(label.id);
                return (
                  <li key={label.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      className={optionRow}
                      onClick={() =>
                        onChange(isSelected ? selected.filter((id) => id !== label.id) : [...selected, label.id])
                      }
                    >
                      <span
                        className={cn(
                          "grid size-4 shrink-0 place-items-center rounded border",
                          isSelected ? "border-primary bg-primary text-primary-foreground" : "border-border-strong",
                        )}
                        aria-hidden
                      >
                        {isSelected ? <Check className="size-3" /> : null}
                      </span>
                      <LabelChip label={label} />
                    </button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${label.name}`}
                      onClick={() => setMode({ kind: "edit", label })}
                    >
                      <Pencil />
                    </Button>
                  </li>
                );
              })}
              {labels.length === 0 ? (
                <li className="px-2 py-3 text-center text-[13px] text-muted-foreground">No labels yet</li>
              ) : null}
            </ul>
            <div className="border-t border-border p-1">
              <button type="button" className={optionRow} onClick={() => setMode({ kind: "create" })}>
                <Plus className="size-4 text-muted-foreground" aria-hidden /> Create a label
              </button>
            </div>
          </>
        ) : (
          <>
            <PickerHeader>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Back to labels"
                onClick={() => setMode({ kind: "list" })}
              >
                <ChevronLeft />
              </Button>
              {mode.kind === "create" ? "Create label" : "Edit label"}
            </PickerHeader>
            <LabelForm
              initial={mode.kind === "edit" ? mode.label : undefined}
              onDone={() => setMode({ kind: "list" })}
            />
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function shiftDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function DueDatePicker({
  value,
  onChange,
  children,
}: {
  value: string | null;
  onChange: (date: string | null) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const choose = (date: string | null) => {
    onChange(date);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent aria-label="Due date" className="w-64">
        <PickerHeader>Due date</PickerHeader>
        <div className="space-y-3 p-3">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              ["Today", 0],
              ["Tomorrow", 1],
              ["Next week", 7],
            ].map(([label, days]) => (
              <Button
                key={label}
                type="button"
                size="sm"
                variant="secondary"
                className="px-1 text-xs"
                onClick={() => choose(shiftDays(Number(days)))}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="due-date">Pick a date</Label>
            <Input
              id="due-date"
              type="date"
              defaultValue={value ?? ""}
              className="h-9"
              onChange={(e) => e.currentTarget.value && choose(e.currentTarget.value)}
            />
          </div>
          {value ? (
            <Button type="button" size="sm" variant="danger-ghost" className="w-full" onClick={() => choose(null)}>
              Remove due date
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
