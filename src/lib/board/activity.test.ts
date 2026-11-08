import { describe, expect, it } from "vitest";
import { describeActivity } from "./activity";

describe("describeActivity", () => {
  it("describes moves and renames", () => {
    expect(describeActivity("card.moved", { from: "To do", to: "Done" })).toBe("moved this card from To do to Done");
    expect(describeActivity("card.renamed", { from: "Old", to: "New" })).toBe("renamed this card from “Old”");
  });
  it("describes assignee changes with natural lists", () => {
    expect(
      describeActivity("card.assignees_changed", {
        added: ["Ana", "Ben", "Cy"],
        removed: [],
      }),
    ).toBe("assigned Ana, Ben and Cy");
    expect(
      describeActivity("card.assignees_changed", {
        added: ["Ana"],
        removed: ["Ben"],
      }),
    ).toBe("assigned Ana and unassigned Ben");
  });
  it("describes label and due date changes", () => {
    expect(describeActivity("card.labels_changed", { added: ["Bug"], removed: [] })).toBe("added Bug label");
    expect(describeActivity("card.due_changed", { from: null, to: "2030-01-15" })).toBe(
      "set the due date to Jan 15, 2030",
    );
    expect(describeActivity("card.due_changed", { from: "2030-01-15", to: null })).toBe("removed the due date");
  });
  it("has a safe fallback", () => expect(describeActivity("unknown", {})).toBe("updated this card"));
});
