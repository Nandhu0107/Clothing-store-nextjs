import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon } from "lucide-react";
import AdminLoading from "@/app/admin/loading";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/session";
import { listBannersForAdmin } from "@/server/banners";

export const metadata: Metadata = { title: "Banners" };

export default function AdminBannersPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <BannersContent />
    </Suspense>
  );
}

async function BannersContent() {
  await requireAdmin();
  const banners = await listBannersForAdmin();
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminPageHeader
        title="Banners"
        description="The first live banner is the big picture on the home page; the next ones show as tiles below it."
        actions={
          <Button asChild>
            <Link href="/admin/banners/new">
              <PlusIcon />
              New banner
            </Link>
          </Button>
        }
      />
      {banners.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No banners yet. The home page shows a plain welcome until you add one.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {banners.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/banners/${b.id}`} className="flex items-center gap-4 rounded-lg border bg-card p-3 hover:border-foreground/30">
                <div className="relative aspect-[12/5] w-40 shrink-0 overflow-hidden rounded bg-muted">
                  <Image src={b.imageUrl} alt="" fill sizes="160px" className="object-cover" />
                </div>
                <div className="flex-1">
                  <p className="font-medium">{b.title ?? "(no headline)"}</p>
                  <p className="text-sm text-muted-foreground">{b.linkUrl ?? "No link"} · order {b.position}</p>
                </div>
                <Badge variant={b.isActive ? "default" : "secondary"}>{b.isActive ? "On" : "Off"}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
