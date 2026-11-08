import type { CardSummary } from "./types";

export const dueFilters = ["any", "overdue", "today", "week", "none"] as const;
export type DueFilter = (typeof dueFilters)[number];

export type CardFilters = {
  assigneeIds: string[];
  labelIds: string[];
  due: DueFilter;
};

export const emptyFilters: CardFilters = {
  assigneeIds: [],
  labelIds: [],
  due: "any",
};

/** Local calendar date as YYYY-MM-DD, matching how due dates are stored. */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export type DueStatus = "overdue" | "today" | "soon" | "later";

export function dueStatus(dueDate: string, now: Date): DueStatus {
  const today = toISODate(now);
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  if (dueDate <= toISODate(addDays(now, 2))) return "soon";
  return "later";
}

function matchesDue(card: CardSummary, due: DueFilter, now: Date): boolean {
  if (due === "any") return true;
  if (due === "none") return card.dueDate === null;
  if (card.dueDate === null) return false;
  const today = toISODate(now);
  if (due === "overdue") return card.dueDate < today;
  if (due === "today") return card.dueDate === today;
  return card.dueDate >= today && card.dueDate <= toISODate(addDays(now, 7));
}

/** Within a facet values are OR-ed (any selected label); facets are AND-ed. */
export function matchesFilters(card: CardSummary, filters: CardFilters, now: Date): boolean {
  if (filters.assigneeIds.length > 0) {
    const wantsUnassigned = filters.assigneeIds.includes("unassigned");
    const hit =
      card.assigneeIds.some((id) => filters.assigneeIds.includes(id)) ||
      (wantsUnassigned && card.assigneeIds.length === 0);
    if (!hit) return false;
  }
  if (filters.labelIds.length > 0 && !card.labelIds.some((id) => filters.labelIds.includes(id))) return false;
  return matchesDue(card, filters.due, now);
}

export function isFiltering(filters: CardFilters): boolean {
  return filters.assigneeIds.length > 0 || filters.labelIds.length > 0 || filters.due !== "any";
}

export function filtersFromSearchParams(params: URLSearchParams): CardFilters {
  const list = (key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
  const due = params.get("due");
  return {
    assigneeIds: list("assignee"),
    labelIds: list("label"),
    due: (dueFilters as readonly string[]).includes(due ?? "") ? (due as DueFilter) : "any",
  };
}

export function applyFiltersToSearchParams(params: URLSearchParams, filters: CardFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (key: string, value: string) => (value ? next.set(key, value) : next.delete(key));
  set("assignee", filters.assigneeIds.join(","));
  set("label", filters.labelIds.join(","));
  set("due", filters.due === "any" ? "" : filters.due);
  return next;
}
