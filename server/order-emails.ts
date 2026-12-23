import "server-only";
import { SITE_URL, STORE_NAME } from "@/lib/config";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { orderConfirmationEmail, type OrderEmailAddress } from "@/lib/emails/order-confirmation";
import { formatINR } from "@/lib/money";
import { orderUpdateEmail, type OrderUpdateKind } from "@/lib/emails/order-update";

/**
 * Sends the confirmation for a paid or COD order, once. The order is stamped
 * before sending and un-stamped if sending fails, so the cron job retries it.
 */
export async function sendOrderConfirmation(orderId: string): Promise<boolean> {
  const now = new Date();
  const { count } = await db.order.updateMany({
    where: {
      id: orderId,
      confirmationEmailSentAt: null,
      status: { in: ["PAID", "COD_CONFIRMED"] },
    },
    data: { confirmationEmailSentAt: now },
  });
  if (count === 0) return false;

  try {
    const order = await db.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true, user: { select: { name: true } } },
    });
    const orderUrl = new URL(`/order/${order.id}`, SITE_URL).toString();
    const content = orderConfirmationEmail({
      number: order.number,
      customerName: order.user.name,
      paymentMethod: order.paymentMethod,
      items: order.items,
      subtotalPaise: order.subtotalPaise,
      discountPaise: order.discountPaise,
      shippingPaise: order.shippingPaise,
      codFeePaise: order.codFeePaise,
      totalPaise: order.totalPaise,
      shippingAddress: order.shippingAddress as OrderEmailAddress,
      orderUrl,
      storeName: STORE_NAME,
    });
    await sendEmail({ to: order.email, ...content, idempotencyKey: `order-confirmation/${order.id}` });

    const notify = process.env.ORDER_NOTIFY_EMAIL;
    if (notify) {
      const method = order.paymentMethod === "COD" ? "cash on delivery" : "paid online";
      await sendEmail({
        to: notify,
        subject: `New order #${order.number}: ${formatINR(order.totalPaise)} (${method})`,
        text: `Order #${order.number} for ${formatINR(order.totalPaise)}, ${method}.\n${order.items
          .map((i) => `${i.quantity} × ${i.productName} (${i.color}, ${i.size}) ${i.sku}`)
          .join("\n")}`,
        html: `<p>Order #${order.number} for ${formatINR(order.totalPaise)}, ${method}.</p>`,
        idempotencyKey: `order-notify/${order.id}`,
      });
    }
    return true;
  } catch (error) {
    console.error(`Order ${orderId}: confirmation email failed; will retry`, error);
    await db.order.updateMany({
      where: { id: orderId, confirmationEmailSentAt: now },
      data: { confirmationEmailSentAt: null },
    });
    return false;
  }
}

/**
 * Best-effort update email (shipped, cancelled, return steps …). The order
 * page always shows the current state, so a failed email isn't retried.
 */
export async function sendOrderUpdate(
  orderId: string,
  kind: OrderUpdateKind,
  options: { details?: string[]; key?: string } = {},
): Promise<void> {
  try {
    const order = await db.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        user: { select: { name: true } },
        shipments: { where: { isReturn: false }, orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    const shipment = order.shipments[0];
    const details =
      options.details ??
      (kind === "shipped" && shipment
        ? [`Courier: ${shipment.courierName ?? "—"}`, `Tracking number (AWB): ${shipment.awb ?? "—"}`]
        : []);
    const content = orderUpdateEmail({
      kind,
      storeName: STORE_NAME,
      customerName: order.user.name,
      orderNumber: order.number,
      orderUrl: new URL(`/account/orders/${order.id}`, SITE_URL).toString(),
      details,
      trackingUrl: kind === "shipped" ? shipment?.trackingUrl : null,
    });
    await sendEmail({
      to: order.email,
      ...content,
      idempotencyKey: `order-${kind}/${options.key ?? order.id}`,
    });
  } catch (error) {
    console.error(`Order ${orderId}: "${kind}" email failed`, error);
  }
}
