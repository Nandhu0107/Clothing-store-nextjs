import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { STORE_NAME } from "@/lib/config";
import { buildPolicy, POLICY_LINKS, type PolicySlug } from "@/lib/policies";
import { getPublicSettings } from "@/server/settings-cache";

export function generateStaticParams() {
  return POLICY_LINKS.map((p) => ({ slug: p.slug }));
}

const isPolicy = (slug: string): slug is PolicySlug => POLICY_LINKS.some((p) => p.slug === slug);

export async function generateMetadata({ params }: PageProps<"/policies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const link = POLICY_LINKS.find((p) => p.slug === slug);
  return link ? { title: link.title } : {};
}

export default function PolicyPage({ params }: PageProps<"/policies/[slug]">) {
  return (
    <Suspense fallback={<PolicySkeleton />}>
      <Policy params={params} />
    </Suspense>
  );
}

function PolicySkeleton() {
  return (
    <div className="mx-auto flex max-w-2xl animate-pulse flex-col gap-4 px-4 py-10" aria-hidden>
      <div className="h-8 w-64 rounded bg-muted" />
      <div className="h-4 w-full rounded bg-muted" />
      <div className="h-4 w-5/6 rounded bg-muted" />
      <div className="h-4 w-4/6 rounded bg-muted" />
    </div>
  );
}

async function Policy({ params }: Pick<PageProps<"/policies/[slug]">, "params">) {
  const { slug } = await params;
  if (!isPolicy(slug)) notFound();
  const { business, checkout } = await getPublicSettings();
  const policy = buildPolicy(slug, business, checkout, STORE_NAME);

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-[12rem_1fr]">
      <nav aria-label="Policies" className="flex flex-col gap-2 text-sm">
        {POLICY_LINKS.map((p) => (
          <Link
            key={p.slug}
            href={`/policies/${p.slug}`}
            aria-current={p.slug === slug ? "page" : undefined}
            className={p.slug === slug ? "font-medium" : "text-muted-foreground hover:text-foreground"}
          >
            {p.title}
          </Link>
        ))}
      </nav>
      <article className="flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{policy.title}</h1>
          <p className="mt-2 text-muted-foreground">{policy.summary}</p>
        </div>
        {policy.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.body.map((paragraph, i) => (
              <p key={i} className="leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}
