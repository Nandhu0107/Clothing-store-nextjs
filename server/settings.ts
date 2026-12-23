import "server-only";
import type { CheckoutSettings } from "@/lib/checkout/pricing";
import { db } from "@/lib/db";
import { STORE_NAME } from "@/lib/config";
import type { BusinessSettings } from "@/lib/validators/business";

// Store settings live in the StoreSetting key/value table (seeded with
// defaults). Read fresh each time: they're tiny and admins expect changes to
// apply at once.

export const CHECKOUT_DEFAULTS: CheckoutSettings = {
  freeShippingThresholdPaise: 99900,
  flatShippingFeePaise: 9900,
  codEnabled: true,
  codMaxOrderPaise: 500000,
  codFeePaise: 0,
};

const isPaise = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

export async function getCheckoutSettings(): Promise<CheckoutSettings> {
  const rows = await db.storeSetting.findMany({
    where: { key: { in: Object.keys(CHECKOUT_DEFAULTS) } },
  });
  const settings = { ...CHECKOUT_DEFAULTS };
  for (const { key, value } of rows) {
    if (key === "codEnabled") {
      if (typeof value === "boolean") settings.codEnabled = value;
    } else if (key in settings && isPaise(value)) {
      (settings as Record<string, number | boolean>)[key] = value;
    }
  }
  return settings;
}

export type ShippingSettings = Pick<
  CheckoutSettings,
  "freeShippingThresholdPaise" | "flatShippingFeePaise"
>;

export async function getShippingSettings(): Promise<ShippingSettings> {
  const { freeShippingThresholdPaise, flatShippingFeePaise } = await getCheckoutSettings();
  return { freeShippingThresholdPaise, flatShippingFeePaise };
}

// ── Business details (invoice, policies, shipping origin) ─────────────────


export const BUSINESS_DEFAULTS: BusinessSettings = {
  legalName: STORE_NAME,
  gstin: null,
  storeState: "",
  address: "",
  contactEmail: "",
  contactPhone: "",
  grievanceOfficer: "",
  pickupPincode: "",
  pickupLocation: "Primary",
  returnWindowDays: 7,
  parcelLengthCm: 30,
  parcelBreadthCm: 25,
  parcelHeightCm: 5,
};

const BUSINESS_PREFIX = "business.";

export async function getBusinessSettings(): Promise<BusinessSettings> {
  const rows = await db.storeSetting.findMany({ where: { key: { startsWith: BUSINESS_PREFIX } } });
  const settings: Record<string, unknown> = { ...BUSINESS_DEFAULTS };
  for (const { key, value } of rows) {
    const name = key.slice(BUSINESS_PREFIX.length);
    const fallback = (BUSINESS_DEFAULTS as Record<string, unknown>)[name];
    if (!(name in BUSINESS_DEFAULTS)) continue;
    if (name === "gstin") {
      // Stored as "" when there is none (JSON columns don't take a bare null).
      settings.gstin = typeof value === "string" && value ? value : null;
    } else if (typeof value === typeof fallback) {
      settings[name] = value;
    }
  }
  return settings as BusinessSettings;
}

export const businessSettingKey = (name: keyof BusinessSettings) => `${BUSINESS_PREFIX}${name}`;
