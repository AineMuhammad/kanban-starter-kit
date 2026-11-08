import { describe, expect, it } from "vitest";
import {
  applyFiltersToSearchParams,
  dueStatus,
  emptyFilters,
  filtersFromSearchParams,
  isFiltering,
  matchesFilters,
} from "./filters";
import type { CardSummary } from "./types";

const now = new Date(2030, 4, 15, 12); // 15 May 2030, local time
const card = (patch: Partial<CardSummary>): CardSummary => ({
  id: "c",
  columnId: "col",
  title: "Card",
  position: "a0",
  dueDate: null,
  hasDescription: false,
  assigneeIds: [],
  labelIds: [],
  checklist: { done: 0, total: 0 },
  commentCount: 0,
  version: 1,
  ...patch,
});

describe("matchesFilters", () => {
  it("passes everything with no filters", () => {
    expect(matchesFilters(card({}), emptyFilters, now)).toBe(true);
    expect(isFiltering(emptyFilters)).toBe(false);
  });

  it("filters by any selected assignee, including unassigned", () => {
    const filters = { ...emptyFilters, assigneeIds: ["u1", "unassigned"] };
    expect(matchesFilters(card({ assigneeIds: ["u1", "u2"] }), filters, now)).toBe(true);
    expect(matchesFilters(card({ assigneeIds: [] }), filters, now)).toBe(true);
    expect(matchesFilters(card({ assigneeIds: ["u3"] }), filters, now)).toBe(false);
  });

  it("filters by any selected label", () => {
    const filters = { ...emptyFilters, labelIds: ["bug"] };
    expect(matchesFilters(card({ labelIds: ["bug", "ui"] }), filters, now)).toBe(true);
    expect(matchesFilters(card({ labelIds: ["ui"] }), filters, now)).toBe(false);
  });

  it("filters by due date windows", () => {
    const due = (d: string | null, f: "overdue" | "today" | "week" | "none") =>
      matchesFilters(card({ dueDate: d }), { ...emptyFilters, due: f }, now);
    expect(due("2030-05-14", "overdue")).toBe(true);
    expect(due("2030-05-15", "overdue")).toBe(false);
    expect(due("2030-05-15", "today")).toBe(true);
    expect(due("2030-05-22", "week")).toBe(true);
    expect(due("2030-05-23", "week")).toBe(false);
    expect(due("2030-05-14", "week")).toBe(false);
    expect(due(null, "none")).toBe(true);
    expect(due(null, "overdue")).toBe(false);
  });

  it("combines facets with AND", () => {
    const filters = {
      assigneeIds: ["u1"],
      labelIds: ["bug"],
      due: "any" as const,
    };
    expect(matchesFilters(card({ assigneeIds: ["u1"], labelIds: ["bug"] }), filters, now)).toBe(true);
    expect(matchesFilters(card({ assigneeIds: ["u1"] }), filters, now)).toBe(false);
  });
});

describe("dueStatus", () => {
  it("classifies dates relative to today", () => {
    expect(dueStatus("2030-05-10", now)).toBe("overdue");
    expect(dueStatus("2030-05-15", now)).toBe("today");
    expect(dueStatus("2030-05-17", now)).toBe("soon");
    expect(dueStatus("2030-06-01", now)).toBe("later");
  });
});

describe("URL round-trip", () => {
  it("serialises filters into search params and back", () => {
    const filters = {
      assigneeIds: ["a", "b"],
      labelIds: ["l"],
      due: "overdue" as const,
    };
    const params = applyFiltersToSearchParams(new URLSearchParams("card=123"), filters);
    expect(params.get("card")).toBe("123");
    expect(filtersFromSearchParams(params)).toEqual(filters);
    expect(applyFiltersToSearchParams(params, emptyFilters).toString()).toBe("card=123");
  });
  it("ignores unknown due values", () => {
    expect(filtersFromSearchParams(new URLSearchParams("due=someday")).due).toBe("any");
  });
});
