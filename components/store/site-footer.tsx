import Link from "next/link";
import { STORE_NAME } from "@/lib/config";
import { POLICY_LINKS } from "@/lib/policies";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-muted print:hidden">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-4 sm:px-6">
        <div>
          <p className="font-semibold">{STORE_NAME}</p>
          <p className="mt-2 text-muted-foreground">
            Clothing delivered across India. Easy returns and size exchanges.
          </p>
        </div>
        <nav aria-label="Help" className="flex flex-col gap-2">
          <p className="font-medium">Help and policies</p>
          {POLICY_LINKS.map((p) => (
            <Link key={p.slug} href={`/policies/${p.slug}`} className="text-muted-foreground hover:text-foreground">
              {p.title}
            </Link>
          ))}
        </nav>
        <nav aria-label="Account" className="flex flex-col gap-2">
          <p className="font-medium">Your account</p>
          <Link href="/account" className="text-muted-foreground hover:text-foreground">
            My account
          </Link>
          <Link href="/account/orders" className="text-muted-foreground hover:text-foreground">
            Your orders
          </Link>
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
          <Link href="/signup" className="text-muted-foreground hover:text-foreground">
            Create account
          </Link>
        </nav>
        <div className="text-muted-foreground sm:text-right">
          <p>Prices include GST.</p>
          <p className="mt-1">Secure payments by Razorpay.</p>
        </div>
      </div>
    </footer>
  );
}
