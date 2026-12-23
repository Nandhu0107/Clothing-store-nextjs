import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeftIcon } from "lucide-react";
import AccountLoading from "@/app/(store)/account/loading";
import { AddressBook } from "@/components/store/address/address-book";
import { requireUser } from "@/lib/session";
import { listAddresses } from "@/server/addresses";

export const metadata: Metadata = {
  title: "Addresses",
  robots: { index: false },
};

export default function AddressesPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AddressesContent />
    </Suspense>
  );
}

async function AddressesContent() {
  const user = await requireUser("/account/addresses");
  const addresses = await listAddresses(user.id);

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
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Addresses</h1>
        <p className="mt-1 text-muted-foreground">Where we deliver your orders.</p>
      </div>
      <AddressBook addresses={addresses} />
    </div>
  );
}
