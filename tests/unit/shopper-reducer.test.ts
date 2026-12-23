import { describe, expect, it } from "vitest";
import { summarizeCart, type CartSummary } from "@/lib/cart/rules";
import {
  initialShopperState,
  shopperReducer,
  type ShopperState,
} from "@/components/store/shopper/shopper-reducer";

const settings = { freeShippingThresholdPaise: 99900 };
const emptyCart = summarizeCart([], settings);

function cartWith(quantity: number): CartSummary {
  return summarizeCart(
    [
      {
        variantId: "v1",
        productId: "p1",
        productName: "Tee",
        productSlug: "tee",
        size: "M",
        color: "Black",
        colorHex: "#000000",
        imageUrl: null,
        imageAlt: "Tee",
        pricePaise: 50000,
        mrpPaise: 80000,
        quantity,
        stock: 10,
        available: true,
      },
    ],
    settings,
  );
}

function snapshot(at: number, cart: CartSummary, wishlistIds: string[], signedIn = true) {
  return { type: "snapshot" as const, snapshot: { at, signedIn, cart, wishlistIds } };
}

describe("shopperReducer", () => {
  it("starts not loaded and becomes loaded with the first server snapshot", () => {
    expect(initialShopperState.loaded).toBe(false);
    const state = shopperReducer(initialShopperState, snapshot(100, cartWith(1), ["p1"]));
    expect(state.loaded).toBe(true);
    expect(state.signedIn).toBe(true);
    expect(state.cart?.itemCount).toBe(1);
    expect([...state.wishlistIds]).toEqual(["p1"]);
  });

  it("keeps a newer action result when an older snapshot arrives later", () => {
    let state: ShopperState = shopperReducer(initialShopperState, snapshot(100, emptyCart, []));
    state = shopperReducer(state, { type: "cart", cart: cartWith(2), at: 300 });
    state = shopperReducer(state, { type: "wishlist", ids: ["p1"], at: 300 });
    // A refresh that read the database at 200 finishes after the action.
    state = shopperReducer(state, snapshot(200, cartWith(1), []));
    expect(state.cart?.itemCount).toBe(2);
    expect([...state.wishlistIds]).toEqual(["p1"]);
  });

  it("takes a snapshot that is newer than the last action result", () => {
    let state: ShopperState = shopperReducer(initialShopperState, snapshot(100, emptyCart, []));
    state = shopperReducer(state, { type: "cart", cart: cartWith(2), at: 300 });
    state = shopperReducer(state, snapshot(400, cartWith(3), ["p9"]));
    expect(state.cart?.itemCount).toBe(3);
    expect([...state.wishlistIds]).toEqual(["p9"]);
  });

  it("ignores an action result older than what is shown", () => {
    let state: ShopperState = shopperReducer(initialShopperState, snapshot(500, cartWith(4), ["p1"]));
    state = shopperReducer(state, { type: "cart", cart: cartWith(1), at: 450 });
    state = shopperReducer(state, { type: "wishlist", ids: [], at: 450 });
    expect(state.cart?.itemCount).toBe(4);
    expect([...state.wishlistIds]).toEqual(["p1"]);
  });

  it("always takes the signed-in flag from the latest snapshot (sign-out)", () => {
    let state: ShopperState = shopperReducer(initialShopperState, snapshot(500, cartWith(1), ["p1"]));
    state = shopperReducer(state, snapshot(900, emptyCart, [], false));
    expect(state.signedIn).toBe(false);
    expect(state.cart?.itemCount).toBe(0);
    expect(state.wishlistIds.size).toBe(0);
  });

  it("opens and closes the bag panel", () => {
    const open = shopperReducer(initialShopperState, { type: "bag", open: true });
    expect(open.bagOpen).toBe(true);
    expect(shopperReducer(open, { type: "bag", open: false }).bagOpen).toBe(false);
  });
});
