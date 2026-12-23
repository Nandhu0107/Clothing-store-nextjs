"use client";

import { createContext, use, useCallback, useEffect, useMemo, useReducer } from "react";
import type { CartSummary } from "@/lib/cart/rules";
import type { ShopperSnapshot } from "@/server/shopper";
import { initialShopperState, shopperReducer, type ShopperState } from "./shopper-reducer";

type ShopperContextValue = ShopperState & {
  applySnapshot: (snapshot: ShopperSnapshot) => void;
  applyCart: (cart: CartSummary, at: number) => void;
  applyWishlist: (ids: string[], at: number) => void;
  setBagOpen: (open: boolean) => void;
};

const ShopperContext = createContext<ShopperContextValue | null>(null);

/** Holds the visitor's bag and wishlist for the whole storefront. */
export function ShopperProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(shopperReducer, initialShopperState);

  const applySnapshot = useCallback(
    (snapshot: ShopperSnapshot) => dispatch({ type: "snapshot", snapshot }),
    [],
  );
  const applyCart = useCallback(
    (cart: CartSummary, at: number) => dispatch({ type: "cart", cart, at }),
    [],
  );
  const applyWishlist = useCallback(
    (ids: string[], at: number) => dispatch({ type: "wishlist", ids, at }),
    [],
  );
  const setBagOpen = useCallback((open: boolean) => dispatch({ type: "bag", open }), []);

  const value = useMemo(
    () => ({ ...state, applySnapshot, applyCart, applyWishlist, setBagOpen }),
    [state, applySnapshot, applyCart, applyWishlist, setBagOpen],
  );
  return <ShopperContext value={value}>{children}</ShopperContext>;
}

export function useShopper(): ShopperContextValue {
  const value = use(ShopperContext);
  if (!value) throw new Error("useShopper must be used inside <ShopperProvider>");
  return value;
}

/** Rendered by the server part (ShopperState); passes each fresh read in. */
export function ShopperSync({ snapshot }: { snapshot: ShopperSnapshot }) {
  const { applySnapshot } = useShopper();
  useEffect(() => applySnapshot(snapshot), [snapshot, applySnapshot]);
  return null;
}
