import { formatINR } from "@/lib/money";

export type OrderEmailAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
};

export type OrderEmailData = {
  number: number;
  customerName: string;
  paymentMethod: "PREPAID" | "COD";
  items: { productName: string; size: string; color: string; quantity: number; lineTotalPaise: number }[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  totalPaise: number;
  shippingAddress: OrderEmailAddress;
  orderUrl: string;
  storeName: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function addressLines(a: OrderEmailAddress): string[] {
  return [
    a.fullName,
    a.line1,
    a.line2,
    a.landmark && `Near ${a.landmark}`,
    `${a.city}, ${a.state} ${a.pincode}`,
    `Mobile: ${a.phone}`,
  ].filter((line): line is string => Boolean(line));
}

function totalRows(order: OrderEmailData): [string, string][] {
  const rows: [string, string][] = [["Items", formatINR(order.subtotalPaise)]];
  if (order.discountPaise > 0) rows.push(["Coupon discount", `−${formatINR(order.discountPaise)}`]);
  rows.push(["Delivery", order.shippingPaise ? formatINR(order.shippingPaise) : "Free"]);
  if (order.codFeePaise > 0) rows.push(["Cash on delivery fee", formatINR(order.codFeePaise)]);
  rows.push(["Total", formatINR(order.totalPaise)]);
  return rows;
}

/** The customer's order confirmation, as HTML and plain text. */
export function orderConfirmationEmail(order: OrderEmailData) {
  const firstName = order.customerName.split(" ")[0] || order.customerName;
  const payment =
    order.paymentMethod === "COD"
      ? `Pay ${formatINR(order.totalPaise)} in cash on delivery.`
      : "Paid online. Thank you!";
  const subject = `${order.storeName} order #${order.number} is confirmed`;

  const text = [
    `Hi ${firstName},`,
    "",
    `Thanks for your order #${order.number}. We'll email you again when it ships.`,
    "",
    ...order.items.map(
      (i) => `${i.quantity} × ${i.productName} (${i.color}, ${i.size}) — ${formatINR(i.lineTotalPaise)}`,
    ),
    "",
    ...totalRows(order).map(([label, value]) => `${label}: ${value}`),
    payment,
    "",
    "Delivering to:",
    ...addressLines(order.shippingAddress),
    "",
    `View your order: ${order.orderUrl}`,
  ].join("\n");

  const cell = 'style="padding:6px 0;border-bottom:1px solid #eee"';
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f6f6;font-family:Arial,Helvetica,sans-serif;color:#111">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:8px;padding:24px">
<tr><td>
<h1 style="font-size:20px;margin:0 0 12px">Order #${order.number} is confirmed</h1>
<p>Hi ${escapeHtml(firstName)}, thanks for shopping with ${escapeHtml(order.storeName)}. We'll email you again when it ships.</p>
<table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px">
${order.items
  .map(
    (i) =>
      `<tr><td ${cell}>${i.quantity} × ${escapeHtml(i.productName)}<br><span style="color:#666">${escapeHtml(i.color)}, ${escapeHtml(i.size)}</span></td><td ${cell} align="right">${formatINR(i.lineTotalPaise)}</td></tr>`,
  )
  .join("\n")}
${totalRows(order)
  .map(
    ([label, value]) =>
      `<tr><td style="padding:4px 0${label === "Total" ? ";font-weight:bold" : ""}">${label}</td><td align="right" style="padding:4px 0${label === "Total" ? ";font-weight:bold" : ""}">${value}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="font-weight:bold">${payment}</p>
<p style="font-size:14px;line-height:1.5"><strong>Delivering to</strong><br>${addressLines(order.shippingAddress).map(escapeHtml).join("<br>")}</p>
<p><a href="${escapeHtml(order.orderUrl)}" style="display:inline-block;background:#111;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">View your order</a></p>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
