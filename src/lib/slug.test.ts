import { describe, expect, it } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Acme Inc.")).toBe("acme-inc");
    expect(slugify("  Café   Crème ")).toBe("cafe-creme");
    expect(slugify("Über—Team #1!")).toBe("uber-team-1");
  });
  it("falls back when nothing usable remains", () => expect(slugify("💥💥")).toBe("workspace"));
  it("caps the length without a trailing dash", () => {
    const slug = slugify("a".repeat(39) + " bbbb");
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
  });
});
