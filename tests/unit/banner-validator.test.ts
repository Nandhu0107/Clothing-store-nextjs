import { describe, expect, it } from "vitest";
import { bannerInputSchema } from "@/lib/validators/banner";

const base = {
  title: " Diwali sale ",
  subtitle: "",
  imageUrl: "/media/products/abc.webp",
  linkUrl: "/c/men",
  position: "0",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

describe("bannerInputSchema", () => {
  it("trims text and empties optional fields", () => {
    expect(bannerInputSchema.parse(base)).toEqual({
      title: "Diwali sale",
      subtitle: null,
      imageUrl: "/media/products/abc.webp",
      linkUrl: "/c/men",
      position: 0,
      startsAt: null,
      endsAt: null,
      isActive: true,
    });
  });

  it("only links within the store or to https sites", () => {
    expect(bannerInputSchema.safeParse({ ...base, linkUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(bannerInputSchema.safeParse({ ...base, linkUrl: "//evil.example" }).success).toBe(false);
    expect(bannerInputSchema.safeParse({ ...base, linkUrl: "https://instagram.com/store" }).success).toBe(true);
  });

  it("needs an uploaded image", () => {
    expect(bannerInputSchema.safeParse({ ...base, imageUrl: "" }).success).toBe(false);
    expect(bannerInputSchema.safeParse({ ...base, imageUrl: "javascript:x" }).success).toBe(false);
  });
});
