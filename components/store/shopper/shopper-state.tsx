import { getShopperSnapshot } from "@/server/shopper";
import { ShopperSync } from "./shopper-provider";

/** Per-request bag and wishlist for the client ShopperProvider. Render inside <Suspense>. */
export async function ShopperState() {
  return <ShopperSync snapshot={await getShopperSnapshot()} />;
}
