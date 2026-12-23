import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getBusinessSettings, getCheckoutSettings } from "@/server/settings";

export const SETTINGS_TAG = "settings";

/** Settings for public pages (policies), refreshed when an admin saves them. */
export async function getPublicSettings() {
  "use cache";
  cacheLife("days");
  cacheTag(SETTINGS_TAG);
  const [business, checkout] = await Promise.all([getBusinessSettings(), getCheckoutSettings()]);
  return { business, checkout };
}
