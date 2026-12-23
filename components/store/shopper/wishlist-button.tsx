"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HeartIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { setWishlisted } from "@/server/actions/wishlist";
import { useShopper } from "./shopper-provider";

/** The login page, coming back here and saving `productId` (see SaveAfterLogin). */
function loginToSave(productId: string) {
  const here = new URL(window.location.href);
  here.searchParams.set("save", productId);
  return `/login?next=${encodeURIComponent(here.pathname + here.search)}`;
}

/**
 * Heart toggle. `productName` is for buttons in a list of products (cards),
 * so each button says which product it saves.
 */
export function WishlistButton({
  productId,
  productName,
  className,
}: {
  productId: string;
  productName?: string;
  className?: string;
}) {
  const router = useRouter();
  const { loaded, signedIn, wishlistIds, applyWishlist } = useShopper();
  const [saved, setSavedOptimistic] = useOptimistic(wishlistIds.has(productId));
  const [pending, startTransition] = useTransition();

  const label = saved
    ? productName ? `Remove ${productName} from wishlist` : "Remove from wishlist"
    : productName ? `Save ${productName} to wishlist` : "Save to wishlist";

  function toggle() {
    if (loaded && !signedIn) {
      router.push(loginToSave(productId));
      return;
    }
    startTransition(async () => {
      setSavedOptimistic(!saved);
      const result = await setWishlisted(productId, !saved);
      if (result.ok) applyWishlist(result.productIds, result.at);
      else if (result.needsLogin) router.push(loginToSave(productId));
      else toast.error(result.error ?? "Something went wrong. Please try again.");
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-label={label}
      title={label}
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full border bg-background/90 shadow-xs transition-colors hover:bg-background disabled:opacity-70",
        className,
      )}
    >
      <HeartIcon
        aria-hidden
        className={cn("size-4.5", saved && "fill-rose-600 text-rose-600")}
      />
    </button>
  );
}
