import { describe, expect, it } from "vitest";
import { can } from "./permissions";

describe("can", () => {
  it("gives viewers read-only access", () => {
    expect(can("viewer", "board:view")).toBe(true);
    expect(can("viewer", "workspace:view")).toBe(true);
    for (const permission of [
      "board:edit-content",
      "board:create",
      "comment:create",
      "members:manage",
      "board:delete",
    ] as const) {
      expect(can("viewer", permission)).toBe(false);
    }
  });

  it("lets members collaborate but not administer", () => {
    expect(can("member", "board:edit-content")).toBe(true);
    expect(can("member", "comment:create")).toBe(true);
    expect(can("member", "board:create")).toBe(true);
    expect(can("member", "members:manage")).toBe(false);
    expect(can("member", "board:delete")).toBe(false);
    expect(can("member", "comment:moderate")).toBe(false);
  });

  it("gives owners everything", () => {
    for (const permission of ["members:manage", "board:delete", "workspace:delete", "comment:moderate"] as const) {
      expect(can("owner", permission)).toBe(true);
    }
  });

  it("denies people without a role", () => {
    expect(can(null, "board:view")).toBe(false);
    expect(can(undefined, "workspace:view")).toBe(false);
  });
});
