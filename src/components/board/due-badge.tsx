"use client";

import { CalendarClock } from "lucide-react";
import { useSyncExternalStore } from "react";
import { dueStatus } from "@/lib/board/filters";
import { cn } from "@/lib/cn";

const styles = {
  overdue: "bg-danger-soft text-danger-soft-foreground",
  today: "bg-warning-soft text-warning-soft-foreground",
  soon: "bg-warning-soft text-warning-soft-foreground",
  later: "text-muted-foreground",
};
const prefixes = {
  overdue: "Overdue",
  today: "Due today",
  soon: "Due soon",
  later: "Due",
};

export function formatDueDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

// "Today" depends on the viewer's clock, so status is computed only on the client.
const subscribe = () => () => {};
const useNow = () =>
  useSyncExternalStore(
    subscribe,
    () => new Date().toDateString(),
    () => null,
  );

export function DueBadge({ dueDate, className }: { dueDate: string; className?: string }) {
  const today = useNow();
  const status = today ? dueStatus(dueDate, new Date()) : "later";
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded px-1 text-[11px] font-medium",
        styles[status],
        className,
      )}
      title={`${prefixes[status]} ${formatDueDate(dueDate)}`}
    >
      <CalendarClock className="size-3" aria-hidden />
      <span className="sr-only">{prefixes[status]}</span>
      {formatDueDate(dueDate)}
    </span>
  );
}
