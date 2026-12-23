/**
 * Returns `target` only if it is a path on this site (e.g. "/account/orders"),
 * otherwise `fallback`. Stops "?next=https://evil.example" open redirects.
 */
export function safeRedirectPath(
  target: string | null | undefined,
  fallback = "/account",
): string {
  if (!target) return fallback;
  if (!target.startsWith("/") || target.startsWith("//")) return fallback;
  if (target.includes("\\")) return fallback;
  if (target.startsWith("/api/")) return fallback;
  return target;
}
