// The guest bag cookie: a random token naming a signed-out visitor's bag.

export const CART_COOKIE = "cart_token";
export const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** 24 random bytes in base64url (see server/cart-session.ts). */
export function isCartToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{32}$/.test(value);
}
