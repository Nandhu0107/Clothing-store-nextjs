import { describe, expect, it } from "vitest";
import {
  allocateDiscount,
  computeInvoice,
  financialYear,
  formatInvoiceNumber,
  splitInclusiveTax,
} from "@/lib/invoice";

const line = (lineTotalPaise: number, gstRateBps = 500, quantity = 1) => ({
  description: "Tee",
  hsnCode: "6109",
  gstRateBps,
  quantity,
  lineTotalPaise,
});

describe("splitInclusiveTax", () => {
  it("takes GST out of a GST-inclusive price", () => {
    expect(splitInclusiveTax(105000, 500)).toEqual({ taxablePaise: 100000, taxPaise: 5000 });
    expect(splitInclusiveTax(112000, 1200)).toEqual({ taxablePaise: 100000, taxPaise: 12000 });
    expect(splitInclusiveTax(99900, 500)).toEqual({ taxablePaise: 95143, taxPaise: 4757 });
  });
});

describe("allocateDiscount", () => {
  it("spreads a discount in proportion and loses no paise", () => {
    expect(allocateDiscount([60000, 40000], 10000)).toEqual([6000, 4000]);
    const shares = allocateDiscount([100, 100, 100], 200);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(200);
    expect(allocateDiscount([5000, 0], 0)).toEqual([0, 0]);
  });
});

describe("computeInvoice", () => {
  it("splits GST into CGST and SGST inside the store's state", () => {
    const invoice = computeInvoice({
      lines: [line(105000)],
      discountPaise: 0,
      shippingPaise: 0,
      codFeePaise: 0,
      sellerState: "Karnataka",
      buyerState: "Karnataka",
    });
    expect(invoice.interState).toBe(false);
    expect(invoice.lines[0]).toMatchObject({ taxablePaise: 100000, cgstPaise: 2500, sgstPaise: 2500, igstPaise: 0 });
  });

  it("uses IGST for another state", () => {
    const invoice = computeInvoice({
      lines: [line(105000)],
      discountPaise: 0,
      shippingPaise: 0,
      codFeePaise: 0,
      sellerState: "Karnataka",
      buyerState: "Kerala",
    });
    expect(invoice.interState).toBe(true);
    expect(invoice.lines[0]).toMatchObject({ cgstPaise: 0, sgstPaise: 0, igstPaise: 5000 });
  });

  it("taxes the discounted price, adds charges at the highest rate, and totals the order", () => {
    const invoice = computeInvoice({
      lines: [line(80000, 500), line(150000, 1200, 2)],
      discountPaise: 23000,
      shippingPaise: 9900,
      codFeePaise: 4000,
      sellerState: "Karnataka",
      buyerState: "Karnataka",
    });
    expect(invoice.lines.map((l) => l.grossPaise)).toEqual([72000, 135000, 9900, 4000]);
    expect(invoice.lines[2]).toMatchObject({ description: "Delivery charges", gstRateBps: 1200 });
    expect(invoice.lines[3]).toMatchObject({ description: "Cash on delivery charges", gstRateBps: 1200 });
    expect(invoice.totals.totalPaise).toBe(80000 + 150000 - 23000 + 9900 + 4000);
    for (const l of invoice.lines) {
      expect(l.taxablePaise + l.cgstPaise + l.sgstPaise + l.igstPaise).toBe(l.grossPaise);
    }
    expect(invoice.totals.taxablePaise + invoice.totals.cgstPaise + invoice.totals.sgstPaise).toBe(
      invoice.totals.totalPaise,
    );
  });
});

describe("financialYear", () => {
  it("runs April to March in India time", () => {
    expect(financialYear(new Date("2026-03-31T18:29:00Z"))).toBe("2025-26"); // 31 Mar 23:59 IST
    expect(financialYear(new Date("2026-03-31T18:30:00Z"))).toBe("2026-27"); // 1 Apr 00:00 IST
    expect(financialYear(new Date("2026-12-15T10:00:00Z"))).toBe("2026-27");
  });
});

describe("formatInvoiceNumber", () => {
  it("fits GST's 16-character limit", () => {
    expect(formatInvoiceNumber("2026-27", 42)).toBe("INV2627-000042");
    expect(formatInvoiceNumber("2026-27", 42).length).toBeLessThanOrEqual(16);
  });
});
