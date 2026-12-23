import { Suspense } from "react";
import { SiteFooter } from "@/components/store/site-footer";
import { SiteHeader } from "@/components/store/site-header";
import { BagDrawer } from "@/components/store/shopper/bag-drawer";
import { SaveAfterLogin } from "@/components/store/shopper/save-after-login";
import { ShopperProvider } from "@/components/store/shopper/shopper-provider";
import { ShopperState } from "@/components/store/shopper/shopper-state";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <ShopperProvider>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <BagDrawer />
      {/* Per-visitor parts: kept out of the static shell. */}
      <Suspense fallback={null}>
        <ShopperState />
      </Suspense>
      <Suspense fallback={null}>
        <SaveAfterLogin />
      </Suspense>
    </ShopperProvider>
  );
}
