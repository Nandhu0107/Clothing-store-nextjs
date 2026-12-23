import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/store/product-card";
import { STORE_NAME } from "@/lib/config";
import { getActiveBanners } from "@/server/banners";
import { getNavCategories, getNewArrivals } from "@/server/catalog";

export default async function HomePage() {
  const [categories, newArrivals, banners] = await Promise.all([
    getNavCategories(),
    getNewArrivals(8),
    getActiveBanners(),
  ]);
  const [hero, ...tiles] = banners;

  return (
    <>
      {hero ? (
        <section className="relative isolate overflow-hidden border-b">
          <div className="relative aspect-[4/3] w-full sm:aspect-[12/5]">
            <Image
              src={hero.imageUrl}
              alt={hero.title ?? ""}
              fill
              preload
              fetchPriority="high"
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
          </div>
          <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-7xl flex-col items-start gap-3 px-4 pb-8 text-white sm:px-6 sm:pb-12">
            {hero.title && (
              <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl">
                {hero.title}
              </h1>
            )}
            {hero.subtitle && (
              <p className="max-w-xl text-lg text-white/90">{hero.subtitle}</p>
            )}
            {hero.linkUrl && (
              <Button size="lg" variant="secondary" asChild>
                <Link href={hero.linkUrl}>Shop now</Link>
              </Button>
            )}
          </div>
        </section>
      ) : (
        <section className="border-b bg-muted/50">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-16 sm:px-6 sm:py-24">
            <p className="text-sm font-medium tracking-widest text-muted-foreground uppercase">
              New season
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
              Everyday clothing, made to fit.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              Shop the latest at {STORE_NAME}. Free size exchanges and easy
              returns on every order.
            </p>
            <div className="flex flex-wrap gap-3">
              {categories.slice(0, 2).map((category) => (
                <Button key={category.id} size="lg" asChild>
                  <Link href={`/c/${category.slug}`}>Shop {category.name}</Link>
                </Button>
              ))}
            </div>
          </div>
        </section>
      )}

      {tiles.length > 0 && (
        <section
          className="mx-auto max-w-7xl px-4 pt-12 sm:px-6"
          aria-label="Offers"
        >
          <ul className="grid gap-4 sm:grid-cols-2">
            {tiles.map((b) => {
              const content = (
                <>
                  <div className="relative aspect-[12/5] overflow-hidden rounded-lg bg-muted">
                    <Image
                      src={b.imageUrl}
                      alt={b.title ?? ""}
                      fill
                      sizes="(min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  {b.title && <p className="mt-2 font-medium">{b.title}</p>}
                  {b.subtitle && (
                    <p className="text-sm text-muted-foreground">
                      {b.subtitle}
                    </p>
                  )}
                </>
              );
              return (
                <li key={b.id}>
                  {b.linkUrl ? (
                    <Link href={b.linkUrl} className="block hover:opacity-90">
                      {content}
                    </Link>
                  ) : (
                    content
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight">
            Shop by category
          </h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {categories.flatMap((parent) =>
              parent.children.map((child) => (
                <li key={child.id}>
                  <Link
                    href={`/c/${child.slug}`}
                    className="group block overflow-hidden rounded-lg border bg-card transition-colors hover:bg-muted"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden bg-muted">
                      {child.imageUrl && (
                        <Image
                          src={child.imageUrl}
                          alt=""
                          fill
                          sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                    </div>
                    <div className="p-3">
                      <span className="block text-xs text-muted-foreground">
                        {parent.name}
                      </span>
                      <span className="font-medium">{child.name}</span>
                    </div>
                  </Link>
                </li>
              )),
            )}
          </ul>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
        <h2 className="text-xl font-semibold tracking-tight">New arrivals</h2>
        {newArrivals.length > 0 ? (
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {newArrivals.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-muted-foreground">
            New products are on their way. Check back soon.
          </p>
        )}
      </section>
    </>
  );
}
