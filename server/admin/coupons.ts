import "server-only";
import { db } from "@/lib/db";
import type { CouponInput } from "@/lib/validators/coupon";

export async function listCouponsForAdmin() {
  return db.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }] });
}

export async function getCouponForAdmin(id: string) {
  return db.coupon.findUnique({ where: { id } });
}

export async function saveCoupon(
  id: string | undefined,
  input: CouponInput,
): Promise<{ ok: true; id: string } | { ok: false; codeTaken: true }> {
  const clash = await db.coupon.findUnique({ where: { code: input.code }, select: { id: true } });
  if (clash && clash.id !== id) return { ok: false, codeTaken: true };
  const coupon = id
    ? await db.coupon.update({ where: { id }, data: input, select: { id: true } })
    : await db.coupon.create({ data: input, select: { id: true } });
  return { ok: true, id: coupon.id };
}

/** Deletes an unused coupon; a used one is switched off instead (orders refer to it). */
export async function deleteCoupon(id: string): Promise<"deleted" | "deactivated"> {
  const used = await db.couponUsage.count({ where: { couponId: id } });
  if (used > 0) {
    await db.coupon.update({ where: { id }, data: { isActive: false } });
    return "deactivated";
  }
  await db.coupon.deleteMany({ where: { id } });
  return "deleted";
}
