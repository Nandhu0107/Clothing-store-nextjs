import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// Data Access Layer for authentication. Every page, Server Action and Route
// Handler that needs the user must go through these helpers. `proxy.ts` only
// does a quick cookie check and is not a security boundary.

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: "user" | "admin";
};

/** The signed-in user, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const requestHeaders = await headers();
  // Better Auth compares the session expiry with the current time. `io()`
  // keeps that check out of prerenders/prefetches so it runs per request.
  await io();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || session.user.banned) return null;
  const { id, name, email, image, role } = session.user;
  return {
    id,
    name,
    email,
    image: image ?? null,
    role: role === "admin" ? "admin" : "user",
  };
});

/** Use in pages/actions that need a signed-in customer. */
export async function requireUser(nextPath?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(
      nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login",
    );
  }
  return user;
}

/**
 * Use in every admin page, Server Action and Route Handler.
 * Signed-out visitors go to the login page; signed-in non-admins get a 404 so
 * the admin area isn't advertised.
 */
export async function requireAdmin(nextPath = "/admin"): Promise<CurrentUser> {
  const user = await requireUser(nextPath);
  if (user.role !== "admin") notFound();
  return user;
}
