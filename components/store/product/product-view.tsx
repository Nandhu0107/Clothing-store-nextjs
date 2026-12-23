"use client";

import Image from "next/image";
import { useMemo, useState, useTransition } from "react";
import { ShoppingBagIcon } from "lucide-react";
import { toast } from "sonner";
import { WishlistButton } from "@/components/store/shopper/wishlist-button";
import { useShopper } from "@/components/store/shopper/shopper-provider";
import { Button } from "@/components/ui/button";
import { sortSizes } from "@/lib/catalog/sizes";
import { discountPercent, formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { addToBag } from "@/server/actions/cart";
import { SizeChartDialog, type SizeChartData } from "./size-chart-dialog";

type Variant = {
  id: string;
  sku: string;
  size: string;
  color: string;
  colorHex: string | null;
  pricePaise: number;
  mrpPaise: number;
  stock: number;
};

type ProductImage = {
  id: string;
  url: string;
  alt: string;
  color: string | null;
};

export type ProductViewData = {
  id: string;
  name: string;
  brand: string | null;
  variants: Variant[];
  images: ProductImage[];
  sizeChart: SizeChartData | null;
};

const LOW_STOCK = 5;

/** Gallery + colour/size picker. Selecting a colour switches the photos. */
export function ProductView({ product }: { product: ProductViewData }) {
  const colors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string | null; inStock: boolean }>();
    for (const v of product.variants) {
      const entry = map.get(v.color) ?? { name: v.color, hex: v.colorHex, inStock: false };
      entry.inStock ||= v.stock > 0;
      map.set(v.color, entry);
    }
    return [...map.values()];
  }, [product.variants]);

  const sizes = useMemo(
    () => sortSizes([...new Set(product.variants.map((v) => v.size))]),
    [product.variants],
  );

  const [color, setColor] = useState(
    () => (colors.find((c) => c.inStock) ?? colors[0])!.name,
  );
  const [size, setSize] = useState<string | null>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const { applyCart, setBagOpen } = useShopper();
  const [adding, startAdding] = useTransition();

  const variantFor = (c: string, s: string) =>
    product.variants.find((v) => v.color === c && v.size === s);

  const selected = size ? variantFor(color, size) : undefined;
  const colorVariants = product.variants.filter((v) => v.color === color);
  const priceSource =
    selected ?? colorVariants.reduce((min, v) => (v.pricePaise < min.pricePaise ? v : min));
  const off = discountPercent(priceSource.mrpPaise, priceSource.pricePaise);

  const images = useMemo(() => {
    const forColor = product.images.filter((img) => img.color === color || img.color === null);
    return forColor.length ? forColor : product.images;
  }, [product.images, color]);
  const mainImage = images[Math.min(imageIndex, images.length - 1)];
  const colorHex = colors.find((c) => c.name === color)?.hex ?? "#e5e5e5";

  function addSelectedToBag() {
    if (!selected) return;
    startAdding(async () => {
      const result = await addToBag(selected.id, 1);
      if (result.cart && result.at !== undefined) applyCart(result.cart, result.at);
      if (result.ok) {
        setBagOpen(true);
        if (result.notice) toast(result.notice);
      } else {
        toast.error(result.error);
      }
    });
  }

  function chooseColor(next: string) {
    setColor(next);
    setImageIndex(0);
    // Keep the size if it's available in the new colour.
    if (size) {
      const v = variantFor(next, size);
      if (!v || v.stock === 0) setSize(null);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      {/* ── Gallery ── */}
      <div className="flex flex-col gap-3">
        <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-muted">
          {mainImage ? (
            <Image
              key={mainImage.id}
              src={mainImage.url}
              alt={mainImage.alt || `${product.name} in ${color}`}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              loading="eager"
              fetchPriority="high"
              className="object-cover"
            />
          ) : (
            <div
              aria-hidden
              className="size-full"
              style={{ background: `linear-gradient(160deg, ${colorHex}33, ${colorHex}bb)` }}
            />
          )}
        </div>
        {images.length > 1 && (
          <ul className="grid grid-cols-5 gap-2" aria-label="More photos">
            {images.map((img, i) => (
              <li key={img.id}>
                <button
                  type="button"
                  onClick={() => setImageIndex(i)}
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === imageIndex}
                  className={cn(
                    "relative block aspect-[3/4] w-full overflow-hidden rounded-md border-2 bg-muted",
                    i === imageIndex ? "border-foreground" : "border-transparent",
                  )}
                >
                  <Image src={img.url} alt="" fill sizes="120px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ── Details and options ── */}
      <div className="flex flex-col gap-6">
        <div>
          {product.brand && (
            <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
              {product.brand}
            </p>
          )}
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {product.name}
          </h1>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
            <span className="text-2xl font-semibold">
              {!selected && colorVariants.some((v) => v.pricePaise !== priceSource.pricePaise) && (
                <span className="text-base font-normal text-muted-foreground">From </span>
              )}
              {formatINR(priceSource.pricePaise)}
            </span>
            {off > 0 && (
              <>
                <span className="text-muted-foreground line-through">
                  <span className="sr-only">MRP </span>
                  {formatINR(priceSource.mrpPaise)}
                </span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  {off}% off
                </span>
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Inclusive of all taxes</p>
        </div>

        <fieldset>
          <legend className="mb-3 text-sm">
            <span className="font-medium">Colour:</span> {color}
          </legend>
          <div className="flex flex-wrap gap-3">
            {colors.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => chooseColor(c.name)}
                aria-pressed={c.name === color}
                aria-label={`${c.name}${c.inStock ? "" : " (sold out)"}`}
                title={c.name}
                className={cn(
                  "relative size-9 rounded-full border transition-shadow",
                  c.name === color && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                  !c.inStock && "opacity-40",
                )}
                style={{ backgroundColor: c.hex ?? undefined }}
              />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <div className="mb-3 flex items-center justify-between">
            <legend className="text-sm">
              <span className="font-medium">Size:</span> {size ?? "Select a size"}
            </legend>
            {product.sizeChart && <SizeChartDialog chart={product.sizeChart} />}
          </div>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const v = variantFor(color, s);
              const available = Boolean(v && v.stock > 0);
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!available}
                  onClick={() => setSize(s)}
                  aria-pressed={s === size}
                  aria-label={available ? `Size ${s}` : `Size ${s}, sold out`}
                  className={cn(
                    "flex h-11 min-w-12 items-center justify-center rounded-md border px-3 text-sm transition-colors",
                    s === size
                      ? "border-foreground bg-foreground text-background"
                      : "bg-card hover:border-foreground",
                    !available &&
                      "cursor-not-allowed text-muted-foreground line-through hover:border-border",
                  )}
                >
                  {s}
                </button>
              );
            })}
          </div>
          <p className="mt-2 h-5 text-sm text-amber-700 dark:text-amber-400" aria-live="polite">
            {selected && selected.stock <= LOW_STOCK ? `Only ${selected.stock} left` : ""}
          </p>
        </fieldset>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button
              size="lg"
              className="h-12 flex-1 text-base"
              disabled={!selected || adding}
              onClick={addSelectedToBag}
            >
              <ShoppingBagIcon />
              {!size ? "Select a size" : adding ? "Adding…" : "Add to bag"}
            </Button>
            <WishlistButton productId={product.id} className="size-12 rounded-md" />
          </div>
          <p className="text-xs text-muted-foreground">
            Free size exchange within 7 days of delivery.
          </p>
        </div>
      </div>
    </div>
  );
}
