"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { setWishlisted } from "@/server/actions/wishlist";
import { useShopper } from "./shopper-provider";

/**
 * A signed-out shopper who taps a heart is sent to log in and back with
 * `?save=<productId>`. This saves that product, then removes the parameter.
 * Uses useSearchParams, so render it inside <Suspense>.
 */
export function SaveAfterLogin() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { applyWishlist } = useShopper();
  const productId = searchParams.get("save");
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!productId || handled.current === productId) return;
    handled.current = productId;

    const rest = new URLSearchParams(searchParams);
    rest.delete("save");
    const cleanUrl = rest.size ? `${pathname}?${rest}` : pathname;

    void setWishlisted(productId, true).then((result) => {
      if (result.ok) {
        applyWishlist(result.productIds, result.at);
        toast.success("Saved to your wishlist");
      } else if (result.error) {
        toast.error(result.error);
      }
      router.replace(cleanUrl, { scroll: false });
    });
  }, [productId, pathname, searchParams, router, applyWishlist]);

  return null;
}
