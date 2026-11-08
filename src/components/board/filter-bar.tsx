"use client";

import { CalendarClock, ChevronDown, Tag, UserRound, X } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, displayName } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { emptyFilters, isFiltering, type CardFilters, type DueFilter } from "@/lib/board/filters";
import type { LabelDTO, MemberDTO } from "@/lib/board/types";
import { cn } from "@/lib/cn";
import { LabelChip } from "./label-chip";

const dueOptions: { value: DueFilter; label: string }[] = [
  { value: "any", label: "Any date" },
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Due today" },
  { value: "week", label: "Due in the next 7 days" },
  { value: "none", label: "No due date" },
];

function FilterButton({
  icon,
  label,
  count,
  children,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="secondary"
          size="sm"
          className={cn(
            "shadow-none",
            count > 0 && "border-ring/50 bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft",
          )}
        >
          {icon}
          {label}
          {count > 0 ? (
            <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
              {count}
            </span>
          ) : null}
          <ChevronDown className="size-3.5! opacity-60" aria-hidden />
        </Button>
      </MenuTrigger>
      <MenuContent className="max-h-80 w-64 overflow-y-auto">{children}</MenuContent>
    </Menu>
  );
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function FilterBar({
  filters,
  onChange,
  members,
  labels,
  shown,
  total,
}: {
  filters: CardFilters;
  onChange: (filters: CardFilters) => void;
  members: MemberDTO[];
  labels: LabelDTO[];
  shown: number;
  total: number;
}) {
  const active = isFiltering(filters);
  const keepOpen = (e: Event) => e.preventDefault();
  return (
    <div
      className="scrollbar-thin flex items-center gap-1.5 overflow-x-auto px-3 py-2.5 sm:px-5"
      role="toolbar"
      aria-label="Filter cards"
    >
      <FilterButton icon={<UserRound />} label="Assignee" count={filters.assigneeIds.length}>
        <MenuCheckboxItem
          checked={filters.assigneeIds.includes("unassigned")}
          onCheckedChange={() =>
            onChange({
              ...filters,
              assigneeIds: toggle(filters.assigneeIds, "unassigned"),
            })
          }
          onSelect={keepOpen}
        >
          <span
            className="grid size-5 place-items-center rounded-full border border-dashed border-border-strong"
            aria-hidden
          />
          Unassigned
        </MenuCheckboxItem>
        <MenuSeparator />
        {members.map((member) => (
          <MenuCheckboxItem
            key={member.id}
            checked={filters.assigneeIds.includes(member.id)}
            onCheckedChange={() =>
              onChange({
                ...filters,
                assigneeIds: toggle(filters.assigneeIds, member.id),
              })
            }
            onSelect={keepOpen}
          >
            <Avatar person={member} size="xs" className="ring-0" />
            <span className="truncate">{displayName(member)}</span>
          </MenuCheckboxItem>
        ))}
      </FilterButton>

      <FilterButton icon={<Tag />} label="Label" count={filters.labelIds.length}>
        {labels.length === 0 ? (
          <p className="px-2 py-1.5 text-[13px] text-muted-foreground">This board has no labels yet.</p>
        ) : null}
        {labels.map((label) => (
          <MenuCheckboxItem
            key={label.id}
            checked={filters.labelIds.includes(label.id)}
            onCheckedChange={() =>
              onChange({
                ...filters,
                labelIds: toggle(filters.labelIds, label.id),
              })
            }
            onSelect={keepOpen}
          >
            <LabelChip label={label} size="xs" />
          </MenuCheckboxItem>
        ))}
      </FilterButton>

      <FilterButton icon={<CalendarClock />} label="Due" count={filters.due === "any" ? 0 : 1}>
        <MenuRadioGroup value={filters.due} onValueChange={(due) => onChange({ ...filters, due: due as DueFilter })}>
          {dueOptions.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </FilterButton>

      {active ? (
        <>
          <Button variant="ghost" size="sm" onClick={() => onChange(emptyFilters)}>
            <X /> Clear
          </Button>
          <span className="ml-1 whitespace-nowrap text-xs text-muted-foreground" aria-live="polite">
            Showing {shown} of {total} cards
          </span>
        </>
      ) : null}
    </div>
  );
}
