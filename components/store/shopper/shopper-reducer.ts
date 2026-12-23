import type { CartSummary } from "@/lib/cart/rules";
import type { ShopperSnapshot } from "@/server/shopper";

export type ShopperState = {
  loaded: boolean;
  signedIn: boolean;
  cart: CartSummary | null;
  cartAt: number;
  wishlistIds: ReadonlySet<string>;
  wishlistAt: number;
  bagOpen: boolean;
};

export type ShopperAction =
  | { type: "snapshot"; snapshot: ShopperSnapshot }
  | { type: "cart"; cart: CartSummary; at: number }
  | { type: "wishlist"; ids: string[]; at: number }
  | { type: "bag"; open: boolean };

// Server reads and action results can arrive out of order (e.g. a page
// refresh started before a Server Action finished). Each carries the server
// time it was read at, and older data never replaces newer data.
export function shopperReducer(state: ShopperState, action: ShopperAction): ShopperState {
  switch (action.type) {
    case "snapshot": {
      const { at, signedIn, cart, wishlistIds } = action.snapshot;
      return {
        ...state,
        loaded: true,
        signedIn,
        ...(at >= state.cartAt && { cart, cartAt: at }),
        ...(at >= state.wishlistAt && { wishlistIds: new Set(wishlistIds), wishlistAt: at }),
      };
    }
    case "cart":
      return action.at >= state.cartAt ? { ...state, cart: action.cart, cartAt: action.at } : state;
    case "wishlist":
      return action.at >= state.wishlistAt
        ? { ...state, wishlistIds: new Set(action.ids), wishlistAt: action.at }
        : state;
    case "bag":
      return { ...state, bagOpen: action.open };
  }
}

export const initialShopperState: ShopperState = {
  loaded: false,
  signedIn: false,
  cart: null,
  cartAt: 0,
  wishlistIds: new Set(),
  wishlistAt: 0,
  bagOpen: false,
};
