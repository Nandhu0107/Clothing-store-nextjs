import "server-only";
import { getBusinessSettings } from "@/server/settings";
import { getShippingProvider } from "@/server/shipping/provider";

export type DeliveryCheck =
  | { status: "ok"; codAvailable: boolean; estimatedDays: number | null }
  | { status: "no-service" }
  /** No courier service, no pickup PIN set, or the check failed: don't block. */
  | { status: "unknown" };

export async function checkDelivery(pincode: string, weightGrams = 500): Promise<DeliveryCheck> {
  try {
    const provider = getShippingProvider();
    const { pickupPincode } = await getBusinessSettings();
    if (!provider || !pickupPincode) return { status: "unknown" };
    const result = await provider.checkServiceability({ pickupPincode, deliveryPincode: pincode, weightGrams, cod: true });
    if (!result.serviceable) return { status: "no-service" };
    return { status: "ok", codAvailable: result.codAvailable, estimatedDays: result.estimatedDays };
  } catch (error) {
    console.error(`Delivery check for ${pincode} failed`, error);
    return { status: "unknown" };
  }
}
