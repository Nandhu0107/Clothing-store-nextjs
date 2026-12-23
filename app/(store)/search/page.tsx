import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListingSkeleton, ProductListing } from "@/components/store/listing/product-listing";
import { searchTerms } from "@/lib/catalog/listing";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="sr-only">Search</h1>
      <Suspense fallback={<SearchForm />}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function SearchForm({ q = "" }: { q?: string }) {
  return (
    <Form action="/search" className="flex max-w-xl gap-2" role="search">
      <Input
        name="q"
        type="search"
        defaultValue={q}
        placeholder="Search for t-shirts, kurtas, jeans…"
        aria-label="Search products"
        maxLength={100}
        autoFocus={!q}
        className="h-10"
      />
      <Button type="submit" size="lg" className="h-10">
        <SearchIcon />
        Search
      </Button>
    </Form>
  );
}

async function SearchResults({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim().slice(0, 100) ?? "";
  const terms = searchTerms(q);

  return (
    <>
      <SearchForm q={q} />
      {terms.length === 0 ? (
        <p className="mt-8 text-muted-foreground">
          {q ? "Type at least 2 letters to search." : "What are you looking for?"}
        </p>
      ) : (
        <>
          <h2 className="mt-8 text-2xl font-semibold tracking-tight">
            Results for “{q}”
          </h2>
          <div className="mt-6">
            <Suspense fallback={<ListingSkeleton />}>
              <ProductListing
                scope={{ terms }}
                basePath="/search"
                searchParams={searchParams}
                extra={{ q }}
              />
            </Suspense>
          </div>
        </>
      )}
    </>
  );
}
