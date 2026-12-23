import Link from "next/link";
import { UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/session";
import { UserMenu } from "./user-menu";

/** Reads the session, so it must be rendered inside <Suspense>. */
export async function AccountMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <Button variant="ghost" size="icon" asChild>
        <Link href="/login" aria-label="Sign in">
          <UserIcon />
        </Link>
      </Button>
    );
  }

  return (
    <UserMenu
      name={user.name}
      email={user.email}
      isAdmin={user.role === "admin"}
    />
  );
}

export function AccountMenuFallback() {
  return (
    <Button variant="ghost" size="icon" disabled aria-label="Account">
      <UserIcon />
    </Button>
  );
}
