// GST tax-invoice maths. Prices include GST, so tax is taken out of each
// amount: taxable = gross × 10000 / (10000 + rate in basis points).
// Confirm the treatment with your CA before launch.

export type InvoiceLineInput = {
  description: string;
  hsnCode: string | null;
  gstRateBps: number;
  quantity: number;
  /** What the customer was charged for the line before the coupon, GST included. */
  lineTotalPaise: number;
};

export type InvoiceLine = {
  description: string;
  hsnCode: string | null;
  gstRateBps: number;
  quantity: number;
  /** Charged amount after the line's share of the coupon, GST included. */
  grossPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
};

export type Invoice = {
  interState: boolean;
  lines: InvoiceLine[];
  totals: {
    taxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalPaise: number;
  };
};

export function splitInclusiveTax(grossPaise: number, rateBps: number) {
  const taxablePaise = Math.round((grossPaise * 10000) / (10000 + rateBps));
  return { taxablePaise, taxPaise: grossPaise - taxablePaise };
}

/**
 * Splits `discountPaise` across amounts in proportion to their size, using
 * the largest remainder so the shares add up exactly.
 */
export function allocateDiscount(amounts: number[], discountPaise: number): number[] {
  const total = amounts.reduce((sum, a) => sum + a, 0);
  if (total <= 0 || discountPaise <= 0) return amounts.map(() => 0);
  const exact = amounts.map((a) => (a * discountPaise) / total);
  const shares = exact.map(Math.floor);
  let left = discountPaise - shares.reduce((sum, s) => sum + s, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    shares[index] += 1;
    left -= 1;
  }
  return shares;
}

export function computeInvoice(input: {
  lines: InvoiceLineInput[];
  discountPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  sellerState: string;
  buyerState: string;
}): Invoice {
  // Unknown store state: treat as inter-state (IGST) rather than guess.
  const interState = !input.sellerState || input.sellerState !== input.buyerState;
  const shares = allocateDiscount(
    input.lines.map((l) => l.lineTotalPaise),
    input.discountPaise,
  );
  // Delivery and COD charges are part of a composite supply of goods, taxed at
  // the principal (highest) goods rate.
  const chargeRate = Math.max(0, ...input.lines.map((l) => l.gstRateBps));

  const rows: Omit<InvoiceLine, "taxablePaise" | "cgstPaise" | "sgstPaise" | "igstPaise">[] = [
    ...input.lines.map((l, i) => ({
      description: l.description,
      hsnCode: l.hsnCode,
      gstRateBps: l.gstRateBps,
      quantity: l.quantity,
      grossPaise: l.lineTotalPaise - shares[i],
    })),
  ];
  if (input.shippingPaise > 0) {
    rows.push({ description: "Delivery charges", hsnCode: null, gstRateBps: chargeRate, quantity: 1, grossPaise: input.shippingPaise });
  }
  if (input.codFeePaise > 0) {
    rows.push({ description: "Cash on delivery charges", hsnCode: null, gstRateBps: chargeRate, quantity: 1, grossPaise: input.codFeePaise });
  }

  const lines = rows.map((row): InvoiceLine => {
    const { taxablePaise, taxPaise } = splitInclusiveTax(row.grossPaise, row.gstRateBps);
    if (interState) return { ...row, taxablePaise, cgstPaise: 0, sgstPaise: 0, igstPaise: taxPaise };
    const cgstPaise = Math.floor(taxPaise / 2);
    return { ...row, taxablePaise, cgstPaise, sgstPaise: taxPaise - cgstPaise, igstPaise: 0 };
  });

  const sum = (key: keyof Pick<InvoiceLine, "taxablePaise" | "cgstPaise" | "sgstPaise" | "igstPaise" | "grossPaise">) =>
    lines.reduce((total, l) => total + l[key], 0);
  return {
    interState,
    lines,
    totals: {
      taxablePaise: sum("taxablePaise"),
      cgstPaise: sum("cgstPaise"),
      sgstPaise: sum("sgstPaise"),
      igstPaise: sum("igstPaise"),
      totalPaise: sum("grossPaise"),
    },
  };
}

const IST_OFFSET_MS = 330 * 60_000;

/** Indian financial year (April–March, India time), e.g. "2026-27". */
export function financialYear(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** "2026-27", 42 → "INV2627-000042" (GST allows at most 16 characters). */
export function formatInvoiceNumber(fy: string, n: number): string {
  return `INV${fy.slice(2, 4)}${fy.slice(5, 7)}-${String(n).padStart(6, "0")}`;
}
