import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { CART_COOKIE, CART_COOKIE_MAX_AGE, isCartToken } from "@/lib/cart/cookie";
import { getCurrentUser } from "@/lib/session";
import type { CartOwner } from "@/server/cart";

/** Whose bag this request uses: the signed-in user's, else the guest cookie's. */
export async function getCartOwner(): Promise<CartOwner | null> {
  const user = await getCurrentUser();
  if (user) return { userId: user.id };
  const token = (await cookies()).get(CART_COOKIE)?.value;
  return isCartToken(token) ? { guestToken: token } : null;
}

/** For Server Actions: like getCartOwner, but starts a guest bag if needed. */
export async function getOrCreateCartOwner(): Promise<CartOwner> {
  const owner = await getCartOwner();
  if (owner) return owner;
  const token = randomBytes(24).toString("base64url");
  (await cookies()).set(CART_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CART_COOKIE_MAX_AGE,
  });
  return { guestToken: token };
}
