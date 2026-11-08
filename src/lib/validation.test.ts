import { describe, expect, it } from "vitest";
import { createCardSchema, inviteSchema, isoDate, moveCardSchema, updateCardSchema } from "./validation";

describe("validation", () => {
  it("trims and bounds titles", () => {
    expect(createCardSchema.parse({ columnId: "c", title: "  Ship  " }).title).toBe("Ship");
    expect(createCardSchema.safeParse({ columnId: "c", title: "   " }).success).toBe(false);
    expect(createCardSchema.safeParse({ columnId: "c", title: "x".repeat(201) }).success).toBe(false);
  });
  it("normalises invite emails and restricts roles", () => {
    expect(
      inviteSchema.parse({
        workspaceId: "w",
        email: " Ana@Example.COM ",
        role: "viewer",
      }).email,
    ).toBe("ana@example.com");
    expect(
      inviteSchema.safeParse({
        workspaceId: "w",
        email: "nope",
        role: "viewer",
      }).success,
    ).toBe(false);
    expect(
      inviteSchema.safeParse({
        workspaceId: "w",
        email: "a@b.co",
        role: "admin",
      }).success,
    ).toBe(false);
  });
  it("accepts real calendar dates only", () => {
    expect(isoDate.safeParse("2030-02-28").success).toBe(true);
    expect(isoDate.safeParse("2030-13-01").success).toBe(false);
    expect(isoDate.safeParse("tomorrow").success).toBe(false);
    expect(updateCardSchema.parse({ cardId: "c", dueDate: null }).dueDate).toBeNull();
  });
  it("accepts neighbour placements", () => {
    expect(
      moveCardSchema.safeParse({
        cardId: "c",
        toColumnId: "k",
        placement: { afterId: null, beforeId: "b" },
      }).success,
    ).toBe(true);
    expect(
      moveCardSchema.safeParse({
        cardId: "c",
        toColumnId: "k",
        placement: { afterId: 5 },
      }).success,
    ).toBe(false);
  });
});
