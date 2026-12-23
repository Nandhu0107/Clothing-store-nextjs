import Link from "next/link";
import { Suspense } from "react";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STORE_NAME } from "@/lib/config";
import { getNavCategories } from "@/server/catalog";
import { AccountMenu, AccountMenuFallback } from "./account-menu";
import { MobileNav } from "./mobile-nav";
import { BagLink } from "./shopper/bag-link";

export async function SiteHeader() {
  const categories = await getNavCategories();

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 print:hidden backdrop-blur supports-backdrop-filter:bg-card/80">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <MobileNav categories={categories} />

        <Link
          href="/"
          className="mr-4 min-w-0 truncate text-base font-semibold tracking-tight sm:text-lg"
        >
          {STORE_NAME}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {categories.map((category) => (
            <Button key={category.id} variant="ghost" asChild>
              <Link href={`/c/${category.slug}`}>{category.name}</Link>
            </Button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/search" aria-label="Search">
              <SearchIcon />
            </Link>
          </Button>
          <Suspense fallback={<AccountMenuFallback />}>
            <AccountMenu />
          </Suspense>
          <BagLink />
        </div>
      </div>
    </header>
  );
}
