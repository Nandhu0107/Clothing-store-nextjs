import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeftIcon } from "lucide-react";
import AccountLoading from "@/app/(store)/account/loading";
import { ProductCard } from "@/components/store/product-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/session";
import { getWishlistCards } from "@/server/wishlist";

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false },
};

export default function WishlistPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <WishlistContent />
    </Suspense>
  );
}

async function WishlistContent() {
  const user = await requireUser("/account/wishlist");
  const products = await getWishlistCards(user.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/account"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeftIcon className="size-4" aria-hidden />
          My account
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Wishlist</h1>
        {products.length > 0 && (
          <p className="mt-1 text-muted-foreground">
            {products.length} saved {products.length === 1 ? "item" : "items"}. Open one to choose
            your size.
          </p>
        )}
      </div>

      {products.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-lg border bg-card p-8">
          <p className="text-lg font-medium">Your wishlist is empty</p>
          <p className="text-muted-foreground">Tap the heart on any product to save it here.</p>
          <Button asChild>
            <Link href="/shop">Start shopping</Link>
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product, index) => (
            <li key={product.id}>
              <ProductCard product={product} eager={index < 4} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
