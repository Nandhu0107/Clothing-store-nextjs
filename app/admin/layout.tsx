import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { STORE_NAME } from "@/lib/config";
import { getCurrentUser, requireAdmin } from "@/lib/session";
import AdminLoading from "./loading";

export const metadata: Metadata = {
  title: { default: "Admin", template: `%s | Admin | ${STORE_NAME}` },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-6 border-b bg-sidebar p-4 print:hidden text-sidebar-foreground md:w-60 md:border-r md:border-b-0">
        <div className="flex items-center justify-between md:flex-col md:items-start md:gap-1">
          <Link href="/admin" className="font-semibold tracking-tight">
            {STORE_NAME}
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            View store
            <ExternalLinkIcon className="size-3" />
          </Link>
        </div>
        <Suspense fallback={<AdminNavLinks pathname={null} />}>
          <AdminNav />
        </Suspense>
        <Suspense>
          <SignedInAs />
        </Suspense>
      </aside>
      <div className="flex-1 overflow-x-auto p-4 sm:p-8 print:p-0">
        <Suspense fallback={<AdminLoading />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </div>
    </div>
  );
}

// Extra safety net on full page loads. Each admin page and Server Action
// still calls requireAdmin() itself, because layouts don't re-render on
// client-side navigation.
async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}

async function SignedInAs() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <div className="mt-auto hidden flex-col gap-3 md:flex">
      <p className="truncate text-xs text-muted-foreground" title={user.email}>
        {user.email}
      </p>
      <SignOutButton size="sm" />
    </div>
  );
}
