import type { Metadata } from "next";
import { BagPage } from "@/components/store/shopper/bag-page";

export const metadata: Metadata = {
  title: "Your bag",
  robots: { index: false },
};

// The bag itself comes from the shopper state loaded in the store layout.
export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Your bag</h1>
      <BagPage />
    </div>
  );
}
