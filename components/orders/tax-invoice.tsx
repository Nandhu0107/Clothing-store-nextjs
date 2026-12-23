import { STORE_NAME } from "@/lib/config";
import { GST_STATE_CODES } from "@/lib/india";
import { computeInvoice } from "@/lib/invoice";
import { formatINR } from "@/lib/money";
import type { BusinessSettings } from "@/lib/validators/business";
import { PrintButton } from "./print-button";

type InvoiceOrder = {
  number: number;
  invoiceNumber: string;
  invoicedAt: Date;
  placedAt: Date | null;
  paymentMethod: "PREPAID" | "COD";
  email: string;
  shippingAddress: unknown;
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  totalPaise: number;
  items: {
    productName: string;
    color: string;
    size: string;
    sku: string;
    hsnCode: string | null;
    gstRateBps: number;
    quantity: number;
    lineTotalPaise: number;
  }[];
};

type Address = { fullName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; state: string; pincode: string };

const date = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const pct = (bps: number) => `${bps / 100}%`;

/** GST tax invoice, laid out for printing on A4. */
export function TaxInvoice({ order, business }: { order: InvoiceOrder; business: BusinessSettings }) {
  const to = order.shippingAddress as Address;
  const invoice = computeInvoice({
    lines: order.items.map((i) => ({
      description: `${i.productName} (${i.color}, ${i.size}) · ${i.sku}`,
      hsnCode: i.hsnCode,
      gstRateBps: i.gstRateBps,
      quantity: i.quantity,
      lineTotalPaise: i.lineTotalPaise,
    })),
    discountPaise: order.discountPaise,
    shippingPaise: order.shippingPaise,
    codFeePaise: order.codFeePaise,
    sellerState: business.storeState,
    buyerState: to.state,
  });
  const placeOfSupply = `${to.state}${GST_STATE_CODES[to.state] ? ` (${GST_STATE_CODES[to.state]})` : ""}`;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 bg-white p-6 text-sm text-black print:max-w-none print:p-0">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">Tax invoice</h1>
          <p className="text-neutral-600">Original for recipient</p>
        </div>
        <PrintButton />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="font-semibold">{business.legalName || STORE_NAME}</p>
          {business.address && <p className="whitespace-pre-line">{business.address}</p>}
          {business.storeState && <p>State: {business.storeState} ({GST_STATE_CODES[business.storeState]})</p>}
          <p>GSTIN: {business.gstin ?? <span className="text-red-700">not set (add it in admin Settings)</span>}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 sm:justify-self-end">
          <dt className="text-neutral-600">Invoice no.</dt>
          <dd className="font-semibold">{order.invoiceNumber}</dd>
          <dt className="text-neutral-600">Invoice date</dt>
          <dd>{date(order.invoicedAt)}</dd>
          <dt className="text-neutral-600">Order</dt>
          <dd>
            #{order.number}
            {order.placedAt ? `, ${date(order.placedAt)}` : ""}
          </dd>
          <dt className="text-neutral-600">Payment</dt>
          <dd>{order.paymentMethod === "COD" ? "Cash on delivery" : "Prepaid (online)"}</dd>
          <dt className="text-neutral-600">Place of supply</dt>
          <dd>{placeOfSupply}</dd>
        </dl>
      </div>

      <div>
        <p className="font-semibold">Bill to / Ship to</p>
        <p>{to.fullName}</p>
        <p>{[to.line1, to.line2, to.landmark].filter(Boolean).join(", ")}</p>
        <p>
          {to.city}, {to.state} {to.pincode}
        </p>
        <p>
          {to.phone} · {order.email}
        </p>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-2 pr-2">#</th>
            <th className="py-2 pr-2">Description</th>
            <th className="py-2 pr-2">HSN</th>
            <th className="py-2 pr-2 text-right">Qty</th>
            <th className="py-2 pr-2 text-right">Taxable value</th>
            <th className="py-2 pr-2 text-right">GST</th>
            {invoice.interState ? (
              <th className="py-2 pr-2 text-right">IGST</th>
            ) : (
              <>
                <th className="py-2 pr-2 text-right">CGST</th>
                <th className="py-2 pr-2 text-right">SGST</th>
              </>
            )}
            <th className="py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line, index) => (
            <tr key={index} className="border-b border-neutral-300 align-top">
              <td className="py-2 pr-2">{index + 1}</td>
              <td className="py-2 pr-2">{line.description}</td>
              <td className="py-2 pr-2">{line.hsnCode ?? "—"}</td>
              <td className="py-2 pr-2 text-right">{line.quantity}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{formatINR(line.taxablePaise)}</td>
              <td className="py-2 pr-2 text-right">{pct(line.gstRateBps)}</td>
              {invoice.interState ? (
                <td className="py-2 pr-2 text-right tabular-nums">{formatINR(line.igstPaise)}</td>
              ) : (
                <>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatINR(line.cgstPaise)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatINR(line.sgstPaise)}</td>
                </>
              )}
              <td className="py-2 text-right tabular-nums">{formatINR(line.grossPaise)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-b border-black font-semibold">
            <td colSpan={4} className="py-2 pr-2 text-right">
              Total
            </td>
            <td className="py-2 pr-2 text-right tabular-nums">{formatINR(invoice.totals.taxablePaise)}</td>
            <td />
            {invoice.interState ? (
              <td className="py-2 pr-2 text-right tabular-nums">{formatINR(invoice.totals.igstPaise)}</td>
            ) : (
              <>
                <td className="py-2 pr-2 text-right tabular-nums">{formatINR(invoice.totals.cgstPaise)}</td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatINR(invoice.totals.sgstPaise)}</td>
              </>
            )}
            <td className="py-2 text-right tabular-nums">{formatINR(invoice.totals.totalPaise)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="text-xs text-neutral-600">
        {order.discountPaise > 0 && <p>Coupon discount of {formatINR(order.discountPaise)} is shared across the items above.</p>}
        <p>Prices include GST. Tax is not payable on reverse charge.</p>
        <p className="mt-4">This is a computer-generated invoice and needs no signature.</p>
      </div>
    </div>
  );
}
