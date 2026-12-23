"use client";

import Link from "next/link";
import { ShoppingBagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useShopper } from "./shopper-provider";

/** Header bag icon with the number of items in the bag. */
export function BagLink() {
  const { cart } = useShopper();
  const count = cart?.itemCount ?? 0;
  const label = count > 0 ? `Bag, ${count} ${count === 1 ? "item" : "items"}` : "Bag";

  return (
    <Button variant="ghost" size="icon" className="relative" asChild>
      <Link href="/cart" aria-label={label}>
        <ShoppingBagIcon />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] leading-none font-semibold text-background tabular-nums"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
