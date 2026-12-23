import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { addItem } from "@/server/cart";
import { getCheckoutQuote, placeOrder } from "@/server/checkout";
import { markOrderPaid } from "@/server/payments";

/** A throwaway ACTIVE product with three variants, and helpers to clean up. */
export async function createFixtures() {
  const id = randomUUID().slice(0, 8);
  const product = await db.product.create({
    data: {
      name: `Fixture Tee ${id}`,
      slug: `fixture-tee-${id}`,
      status: "ACTIVE",
      minPricePaise: 59900,
      variants: {
        create: [
          { sku: `FX-${id}-M`, size: "M", color: "Black", pricePaise: 59900, mrpPaise: 99900, stock: 3 },
          { sku: `FX-${id}-L`, size: "L", color: "Black", pricePaise: 59900, mrpPaise: 99900, stock: 50 },
          { sku: `FX-${id}-XL`, size: "XL", color: "Black", pricePaise: 59900, mrpPaise: 99900, stock: 0 },
        ],
      },
    },
    include: { variants: true },
  });
  const bySize = (size: string) => product.variants.find((v) => v.size === size)!;

  const users: string[] = [];
  async function createUser() {
    const user = await db.user.create({
      // Better Auth makes user ids itself, so the table has no default.
      data: { id: randomUUID(), name: "Fixture Shopper", email: `fixture-${randomUUID()}@example.test` },
    });
    users.push(user.id);
    return user.id;
  }

  async function cleanup() {
    // Orders block deleting their user, so they go first.
    await db.order.deleteMany({ where: { userId: { in: users } } });
    await db.cart.deleteMany({
      where: { OR: [{ userId: { in: users } }, { items: { some: { variant: { productId: product.id } } } }] },
    });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.product.delete({ where: { id: product.id } });
  }

  /** A saved delivery address for the user. */
  async function createAddressFor(userId: string) {
    return db.address.create({
      data: {
        userId,
        fullName: "Fixture Shopper",
        phone: "9876543210",
        line1: "12, MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560001",
        isDefault: true,
      },
    });
  }

  /**
   * A placed order for a new shopper: COD (confirmed at once) or prepaid and
   * paid. Needs PAYMENT_GATEWAY=fake for prepaid.
   */
  async function placedOrder(
    options: { method?: "COD" | "PREPAID"; variantId?: string; quantity?: number; couponCode?: string } = {},
  ) {
    const method = options.method ?? "COD";
    const userId = await createUser();
    const address = await createAddressFor(userId);
    const added = await addItem({ userId }, options.variantId ?? bySize("L").id, options.quantity ?? 1);
    if (!added.ok) throw new Error(added.error);
    const quote = await getCheckoutQuote(userId, { paymentMethod: method, couponCode: options.couponCode });
    const placed = await placeOrder(userId, {
      addressId: address.id,
      paymentMethod: method,
      couponCode: options.couponCode,
      expectedTotalPaise: quote.totals.totalPaise,
    });
    if (!placed.ok) throw new Error(placed.error);
    if (placed.payment) {
      const paid = await markOrderPaid(placed.payment.gatewayOrderId, {
        paymentId: `pay_${randomUUID().slice(0, 14)}`,
        amountPaise: placed.payment.amountPaise,
      });
      if (paid.outcome !== "paid") throw new Error(`payment: ${paid.outcome}`);
    }
    return { userId, orderId: placed.orderId, totalPaise: quote.totals.totalPaise };
  }

  return {
    product,
    placedOrder,
    createAddressFor,
    /** stock 3 */
    medium: bySize("M"),
    /** stock 50 */
    large: bySize("L"),
    /** stock 0 */
    soldOut: bySize("XL"),
    createUser,
    cleanup,
    guestToken: () => `test-${randomUUID()}`,
  };
}
