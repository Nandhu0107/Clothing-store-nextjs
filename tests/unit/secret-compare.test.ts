import { describe, expect, it } from "vitest";
import { secretsMatch } from "@/lib/secret-compare";

describe("secretsMatch", () => {
  it("matches only the same secret", () => {
    expect(secretsMatch("Bearer abc", "Bearer abc")).toBe(true);
    expect(secretsMatch("Bearer abd", "Bearer abc")).toBe(false);
    expect(secretsMatch("", "Bearer abc")).toBe(false);
  });

  it("never matches when no secret is configured", () => {
    expect(secretsMatch("", "")).toBe(false);
  });
});
