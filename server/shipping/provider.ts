import "server-only";
import { randomInt } from "node:crypto";

// Courier booking. Shiprocket in real use; a fake one (SHIPPING_PROVIDER=fake)
// for development and tests; or none, when the admin enters courier and AWB
// by hand.

export type ShipTo = {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
};

export type ShipmentRequest = {
  /** Our order number, sent as Shiprocket's order_id. */
  reference: string;
  orderDate: Date;
  pickupLocation: string;
  customer: ShipTo;
  items: { name: string; sku: string; units: number; sellingPricePaise: number; hsn: string | null }[];
  paymentMethod: "PREPAID" | "COD";
  subTotalPaise: number;
  shippingPaise: number;
  discountPaise: number;
  weightGrams: number;
  dimensionsCm: { length: number; breadth: number; height: number };
};

export type ShipmentBooked = {
  providerOrderId: string;
  providerShipmentId: string;
  awb: string;
  courierName: string;
  labelUrl: string | null;
  trackingUrl: string | null;
  pickupScheduledAt: Date | null;
};

export type TrackingEvent = { at: string; status: string; location: string | null; activity: string | null };

export type Serviceability = { serviceable: boolean; codAvailable: boolean; estimatedDays: number | null };

export type ShippingProvider = {
  kind: "shiprocket" | "fake";
  checkServiceability(input: {
    pickupPincode: string;
    deliveryPincode: string;
    weightGrams: number;
    cod: boolean;
  }): Promise<Serviceability>;
  createShipment(input: ShipmentRequest): Promise<ShipmentBooked>;
  /** Reverse pickup from the customer back to the pickup location. */
  createReturnPickup(input: ShipmentRequest): Promise<ShipmentBooked>;
  /** Latest courier status. `knownStatus` lets the fake move one step on. */
  track(awb: string, knownStatus: string | null): Promise<{ status: string; events: TrackingEvent[] }>;
};

// ── Fake ──────────────────────────────────────────────────────────────────

// Test PIN codes: 99xxxx isn't served; 98xxxx is served without COD.
const FAKE_STEPS = ["PICKED UP", "IN TRANSIT", "OUT FOR DELIVERY", "DELIVERED"];

function fakeBooking(prefix: string): ShipmentBooked {
  const digits = Array.from({ length: 10 }, () => randomInt(10)).join("");
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return {
    providerOrderId: `${prefix}${digits.slice(0, 7)}`,
    providerShipmentId: `${prefix}${digits.slice(3)}`,
    awb: `FAKE${digits}`,
    courierName: "Test Courier",
    labelUrl: null,
    trackingUrl: null,
    pickupScheduledAt: tomorrow,
  };
}

const fakeProvider: ShippingProvider = {
  kind: "fake",
  async checkServiceability({ pickupPincode, deliveryPincode }) {
    if (deliveryPincode.startsWith("99")) return { serviceable: false, codAvailable: false, estimatedDays: null };
    const estimatedDays =
      pickupPincode.slice(0, 2) === deliveryPincode.slice(0, 2) ? 2 : pickupPincode[0] === deliveryPincode[0] ? 4 : 6;
    return { serviceable: true, codAvailable: !deliveryPincode.startsWith("98"), estimatedDays };
  },
  async createShipment() {
    return fakeBooking("F");
  },
  async createReturnPickup() {
    return fakeBooking("R");
  },
  async track(_awb, knownStatus) {
    const index = knownStatus ? FAKE_STEPS.indexOf(knownStatus.toUpperCase()) : -1;
    const status = FAKE_STEPS[Math.min(index + 1, FAKE_STEPS.length - 1)];
    return {
      status,
      events: [{ at: new Date().toISOString(), status, location: "Test hub", activity: `Test: ${status.toLowerCase()}` }],
    };
  },
};

// ── Shiprocket ────────────────────────────────────────────────────────────
// https://apidocs.shiprocket.in — responses are parsed defensively: check the
// first real shipment end to end before launch.

const BASE = "https://apiv2.shiprocket.in/v1/external";
const rupees = (paise: number) => Math.round(paise) / 100;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : null);

function shiprocketProvider(email: string, password: string): ShippingProvider {
  // Tokens last 10 days; renew after 9, or at once on a 401.
  let token: { value: string; expiresAt: number } | null = null;

  async function login(): Promise<string> {
    const response = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = obj(await response.json().catch(() => null));
    const value = str(body.token);
    if (!response.ok || !value) throw new Error(`Shiprocket login failed (${response.status})`);
    token = { value, expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000 };
    return value;
  }

  async function call(path: string, init: { method?: string; body?: unknown } = {}, retry = true): Promise<Json> {
    const bearer = token && token.expiresAt > Date.now() ? token.value : await login();
    const response = await fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401 && retry) {
      token = null;
      return call(path, init, false);
    }
    const body = obj(await response.json().catch(() => null));
    if (!response.ok) {
      throw new Error(`Shiprocket ${path} failed (${response.status}): ${str(body.message) ?? "no details"}`);
    }
    return body;
  }

  function orderPayload(input: ShipmentRequest) {
    const date = new Date(input.orderDate.getTime() + 330 * 60_000).toISOString(); // India time
    const [first, ...rest] = input.customer.name.trim().split(/\s+/);
    return {
      order_id: input.reference,
      order_date: `${date.slice(0, 10)} ${date.slice(11, 16)}`,
      pickup_location: input.pickupLocation,
      order_items: input.items.map((item) => ({
        name: item.name,
        sku: item.sku,
        units: item.units,
        selling_price: rupees(item.sellingPricePaise),
        hsn: item.hsn ?? "",
      })),
      payment_method: input.paymentMethod === "COD" ? "COD" : "Prepaid",
      shipping_charges: rupees(input.shippingPaise),
      total_discount: rupees(input.discountPaise),
      sub_total: rupees(input.subTotalPaise),
      length: input.dimensionsCm.length,
      breadth: input.dimensionsCm.breadth,
      height: input.dimensionsCm.height,
      weight: Math.max(input.weightGrams, 100) / 1000,
      _customer: { first, last: rest.join(" ") },
    };
  }

  async function book(created: Json): Promise<ShipmentBooked> {
    const providerOrderId = str(created.order_id);
    const shipmentId = str(created.shipment_id);
    if (!providerOrderId || !shipmentId) throw new Error("Shiprocket didn't return an order and shipment id");

    const assigned = await call("/courier/assign/awb", { method: "POST", body: { shipment_id: shipmentId } });
    const awbData = obj(obj(assigned.response).data);
    const awb = str(awbData.awb_code) ?? str(assigned.awb_code);
    if (!awb) throw new Error("Shiprocket didn't assign an AWB (check the wallet balance and pickup address)");
    const courierName = str(awbData.courier_name) ?? "Courier";

    let pickupScheduledAt: Date | null = null;
    try {
      const pickup = await call("/courier/generate/pickup", { method: "POST", body: { shipment_id: [shipmentId] } });
      const when = str(obj(pickup.response).pickup_scheduled_date);
      pickupScheduledAt = when ? new Date(when) : null;
    } catch (error) {
      console.error("Shiprocket pickup request failed; schedule it in the Shiprocket panel", error);
    }

    let labelUrl: string | null = null;
    try {
      const label = await call("/courier/generate/label", { method: "POST", body: { shipment_id: [shipmentId] } });
      labelUrl = str(label.label_url);
    } catch (error) {
      console.error("Shiprocket label request failed; download it from the Shiprocket panel", error);
    }

    return {
      providerOrderId,
      providerShipmentId: shipmentId,
      awb,
      courierName,
      labelUrl,
      trackingUrl: `https://shiprocket.co/tracking/${awb}`,
      pickupScheduledAt: pickupScheduledAt && !Number.isNaN(pickupScheduledAt.getTime()) ? pickupScheduledAt : null,
    };
  }

  return {
    kind: "shiprocket",
    async checkServiceability({ pickupPincode, deliveryPincode, weightGrams, cod }) {
      const query = new URLSearchParams({
        pickup_postcode: pickupPincode,
        delivery_postcode: deliveryPincode,
        weight: String(Math.max(weightGrams, 100) / 1000),
        cod: cod ? "1" : "0",
      });
      const body = await call(`/courier/serviceability/?${query}`);
      const data = obj(body.data);
      const couriers = (Array.isArray(data.available_courier_companies)
        ? data.available_courier_companies
        : Array.isArray(body.data)
          ? body.data
          : []) as Json[];
      if (couriers.length === 0) return { serviceable: false, codAvailable: false, estimatedDays: null };
      const days = couriers
        .map((c) => Number(c.estimated_delivery_days))
        .filter((d) => Number.isFinite(d) && d > 0);
      return {
        serviceable: true,
        codAvailable: couriers.some((c) => c.cod === 1 || c.cod === true),
        estimatedDays: days.length ? Math.min(...days) : null,
      };
    },
    async createShipment(input) {
      const { _customer, ...payload } = orderPayload(input);
      const c = input.customer;
      const created = await call("/orders/create/adhoc", {
        method: "POST",
        body: {
          ...payload,
          billing_customer_name: _customer.first,
          billing_last_name: _customer.last,
          billing_address: c.line1,
          billing_address_2: c.line2 ?? "",
          billing_city: c.city,
          billing_pincode: c.pincode,
          billing_state: c.state,
          billing_country: "India",
          billing_email: c.email,
          billing_phone: c.phone,
          shipping_is_billing: true,
        },
      });
      return book(created);
    },
    async createReturnPickup(input) {
      const { _customer, ...payload } = orderPayload(input);
      const c = input.customer;
      const created = await call("/orders/create/return", {
        method: "POST",
        body: {
          ...payload,
          payment_method: "Prepaid",
          pickup_customer_name: _customer.first,
          pickup_last_name: _customer.last,
          pickup_address: c.line1,
          pickup_address_2: c.line2 ?? "",
          pickup_city: c.city,
          pickup_state: c.state,
          pickup_country: "India",
          pickup_pincode: c.pincode,
          pickup_email: c.email,
          pickup_phone: c.phone,
        },
      });
      return book(created);
    },
    async track(awb) {
      const body = await call(`/courier/track/awb/${encodeURIComponent(awb)}`);
      const data = obj(body.tracking_data);
      const track = (Array.isArray(data.shipment_track) ? data.shipment_track : []) as Json[];
      const activities = (Array.isArray(data.shipment_track_activities) ? data.shipment_track_activities : []) as Json[];
      const status = str(track[0]?.current_status) ?? "";
      return {
        status,
        events: activities.map((a) => ({
          at: str(a.date) ?? "",
          status: str(a["sr-status-label"]) ?? str(a.status) ?? "",
          location: str(a.location),
          activity: str(a.activity),
        })),
      };
    },
  };
}

/** The configured courier service, or null for manual shipping. */
export function getShippingProvider(): ShippingProvider | null {
  if (process.env.SHIPPING_PROVIDER === "fake") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SHIPPING_PROVIDER=fake is not allowed in production");
    }
    return fakeProvider;
  }
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;
  return email && password ? shiprocketProvider(email, password) : null;
}
