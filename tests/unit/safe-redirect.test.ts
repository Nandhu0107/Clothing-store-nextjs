import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/safe-redirect";

describe("safeRedirectPath", () => {
  it("allows paths on this site", () => {
    expect(safeRedirectPath("/account/orders?page=2")).toBe("/account/orders?page=2");
    expect(safeRedirectPath("/")).toBe("/");
  });

  it("falls back for missing values", () => {
    expect(safeRedirectPath(null)).toBe("/account");
    expect(safeRedirectPath("", "/")).toBe("/");
  });

  it("blocks redirects to other sites", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/account");
    expect(safeRedirectPath("//evil.example")).toBe("/account");
    expect(safeRedirectPath("/\\evil.example")).toBe("/account");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/account");
  });

  it("blocks API routes", () => {
    expect(safeRedirectPath("/api/auth/sign-out")).toBe("/account");
  });
});
