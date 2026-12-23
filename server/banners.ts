import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import type { BannerInput } from "@/lib/validators/banner";

export const BANNERS_TAG = "banners";

/** Live banners for the home page. Re-read every few minutes so start/end times apply. */
export async function getActiveBanners() {
  "use cache";
  cacheLife("minutes");
  cacheTag(BANNERS_TAG);
  const now = new Date();
  return db.banner.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    },
    orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    take: 5,
    select: { id: true, title: true, subtitle: true, imageUrl: true, linkUrl: true },
  });
}

export async function listBannersForAdmin() {
  return db.banner.findMany({ orderBy: [{ position: "asc" }, { createdAt: "desc" }] });
}

export async function getBannerForAdmin(id: string) {
  return db.banner.findUnique({ where: { id } });
}

export async function saveBanner(id: string | undefined, input: BannerInput) {
  return id ? db.banner.update({ where: { id }, data: input }) : db.banner.create({ data: input });
}

export async function deleteBanner(id: string) {
  await db.banner.deleteMany({ where: { id } });
}
