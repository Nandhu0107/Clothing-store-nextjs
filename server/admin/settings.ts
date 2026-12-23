import "server-only";
import { updateTag } from "next/cache";
import type { CheckoutSettings } from "@/lib/checkout/pricing";
import { db } from "@/lib/db";
import type { BusinessSettings } from "@/lib/validators/business";
import { businessSettingKey } from "@/server/settings";
import { SETTINGS_TAG } from "@/server/settings-cache";

async function saveSettings(entries: [string, unknown][]): Promise<void> {
  await db.$transaction(
    entries.map(([key, value]) =>
      db.storeSetting.upsert({
        where: { key },
        update: { value: value as never },
        create: { key, value: value as never },
      }),
    ),
  );
}

export async function saveCheckoutSettings(settings: CheckoutSettings): Promise<void> {
  await saveSettings(Object.entries(settings));
  updateTag(SETTINGS_TAG);
}

export async function saveBusinessSettings(settings: BusinessSettings): Promise<void> {
  await saveSettings(
    Object.entries(settings).map(([name, value]) => [
      businessSettingKey(name as keyof BusinessSettings),
      value ?? "",
    ]),
  );
  updateTag(SETTINGS_TAG);
}
