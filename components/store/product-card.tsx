import Image from "next/image";
import Link from "next/link";
import { discountPercent, formatINR } from "@/lib/money";
import type { ProductCardData } from "@/server/catalog";
import { WishlistButton } from "./shopper/wishlist-button";

/** eager: load the photo at once; set it for cards in the first visible row. */
export function ProductCard({ product, eager = false }: { product: ProductCardData; eager?: boolean }) {
  const off = discountPercent(product.mrpPaise, product.pricePaise);
  const firstHex = product.colors[0]?.hex ?? "#e5e5e5";

  return (
    // The heart sits beside the link, not inside it: no buttons inside links.
    <div className="relative">
      <Link href={`/p/${product.slug}`} className="group flex flex-col gap-3">
        <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-muted">
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.imageAlt}
              fill
              sizes="(min-width: 1024px) 25vw, 50vw"
              loading={eager ? "eager" : undefined}
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            // Placeholder until product photos are uploaded.
            <div
              aria-hidden
              className="size-full transition-transform duration-300 group-hover:scale-105"
              style={{
                background: `linear-gradient(160deg, ${firstHex}33, ${firstHex}aa)`,
              }}
            />
          )}
          {!product.inStock && (
            <span className="absolute top-2 left-2 rounded bg-background/90 px-2 py-0.5 text-xs font-medium">
              Sold out
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-1 text-sm font-medium">{product.name}</h3>
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-semibold">
              {formatINR(product.pricePaise)}
            </span>
            {off > 0 && (
              <>
                <span className="text-muted-foreground line-through">
                  <span className="sr-only">MRP </span>
                  {formatINR(product.mrpPaise)}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  {off}% off
                </span>
              </>
            )}
          </p>
          {product.colors.length > 1 && (
            <div
              className="flex items-center gap-1"
              aria-label={`${product.colors.length} colours`}
            >
              {product.colors.slice(0, 5).map((color) => (
                <span
                  key={color.name}
                  title={color.name}
                  className="size-3 rounded-full border"
                  style={{ backgroundColor: color.hex ?? undefined }}
                />
              ))}
            </div>
          )}
        </div>
      </Link>
      <WishlistButton
        productId={product.id}
        productName={product.name}
        className="absolute top-2 right-2"
      />
    </div>
  );
}
