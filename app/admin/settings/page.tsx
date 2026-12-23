import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { BusinessForm, SettingsForm } from "@/components/admin/commerce-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/session";
import { getBusinessSettings, getCheckoutSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Settings" };

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminSettingsContent />
    </Suspense>
  );
}

const rupees = (paise: number) => String(paise / 100);

async function AdminSettingsContent() {
  await requireAdmin();
  const [s, b] = await Promise.all([getCheckoutSettings(), getBusinessSettings()]);
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title="Settings" description="Delivery charges, cash on delivery and business details. Changes apply at once." />
      <SettingsForm
        settings={{
          freeShippingThreshold: rupees(s.freeShippingThresholdPaise),
          flatShippingFee: rupees(s.flatShippingFeePaise),
          codEnabled: s.codEnabled,
          codMaxOrder: rupees(s.codMaxOrderPaise),
          codFee: rupees(s.codFeePaise),
        }}
      />
      <hr />
      <BusinessForm
        values={{
          legalName: b.legalName,
          gstin: b.gstin ?? "",
          storeState: b.storeState,
          address: b.address,
          contactEmail: b.contactEmail,
          contactPhone: b.contactPhone,
          grievanceOfficer: b.grievanceOfficer,
          pickupPincode: b.pickupPincode,
          pickupLocation: b.pickupLocation,
          returnWindowDays: String(b.returnWindowDays),
          parcelLengthCm: String(b.parcelLengthCm),
          parcelBreadthCm: String(b.parcelBreadthCm),
          parcelHeightCm: String(b.parcelHeightCm),
        }}
      />
    </div>
  );
}
