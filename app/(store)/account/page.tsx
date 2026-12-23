import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false },
};

export default async function AccountPage() {
  const user = await requireUser("/account");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hello, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-muted-foreground">{user.email}</p>
        </div>
        <div className="flex gap-2">
          {user.role === "admin" && (
            <Button asChild>
              <Link href="/admin">Admin panel</Link>
            </Button>
          )}
          <SignOutButton />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            href: "/account/orders",
            title: "Orders",
            text: "Track, cancel or return your orders.",
            cta: "View orders",
          },
          {
            href: "/account/addresses",
            title: "Addresses",
            text: "Save delivery addresses for faster checkout.",
            cta: "Manage addresses",
          },
          {
            href: "/account/wishlist",
            title: "Wishlist",
            text: "Products you’ve saved for later.",
            cta: "View wishlist",
          },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="group rounded-xl">
            <Card className="h-full transition-colors group-hover:border-foreground/30">
              <CardHeader>
                <CardTitle>{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {item.text}
                <p className="mt-3 text-xs font-medium text-foreground">
                  {item.cta} →
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
