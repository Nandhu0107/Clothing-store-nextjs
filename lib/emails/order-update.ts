// Short "something happened to your order" emails.

export type OrderUpdateKind =
  | "shipped"
  | "delivered"
  | "cancelled"
  | "return-approved"
  | "return-rejected"
  | "refunded"
  | "exchange-sent";

const HEADLINES: Record<OrderUpdateKind, (n: number) => { subject: string; heading: string }> = {
  shipped: (n) => ({ subject: `order #${n} has shipped`, heading: "Your order is on its way" }),
  delivered: (n) => ({ subject: `order #${n} was delivered`, heading: "Your order was delivered" }),
  cancelled: (n) => ({ subject: `order #${n} was cancelled`, heading: "Your order was cancelled" }),
  "return-approved": (n) => ({ subject: `return approved for order #${n}`, heading: "Your return is approved" }),
  "return-rejected": (n) => ({ subject: `return request for order #${n}`, heading: "About your return request" }),
  refunded: (n) => ({ subject: `refund for order #${n}`, heading: "Your refund is on its way" }),
  "exchange-sent": (n) => ({ subject: `exchange for order #${n}`, heading: "Your exchange is being sent" }),
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function orderUpdateEmail(input: {
  kind: OrderUpdateKind;
  storeName: string;
  customerName: string;
  orderNumber: number;
  orderUrl: string;
  details: string[];
  trackingUrl?: string | null;
}) {
  const { subject, heading } = HEADLINES[input.kind](input.orderNumber);
  const firstName = input.customerName.trim().split(/\s+/)[0] || "there";
  const text = [
    `Hi ${firstName},`,
    "",
    `${heading}.`,
    ...input.details,
    ...(input.trackingUrl ? [`Track it: ${input.trackingUrl}`] : []),
    "",
    `Order details: ${input.orderUrl}`,
    "",
    input.storeName,
  ].join("\n");
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:#111;font-weight:600">${escapeHtml(label)}</a>`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#111;line-height:1.5;max-width:560px;margin:0 auto;padding:24px">
<p>Hi ${escapeHtml(firstName)},</p>
<h1 style="font-size:20px;margin:16px 0">${escapeHtml(heading)}</h1>
${input.details.map((d) => `<p style="margin:4px 0">${escapeHtml(d)}</p>`).join("\n")}
${input.trackingUrl ? `<p style="margin:16px 0">${link(input.trackingUrl, "Track your parcel")}</p>` : ""}
<p style="margin:16px 0">${link(input.orderUrl, `View order #${input.orderNumber}`)}</p>
<p style="color:#666;font-size:13px">${escapeHtml(input.storeName)}</p>
</body></html>`;
  return { subject: `${input.storeName} ${subject}`, html, text };
}
