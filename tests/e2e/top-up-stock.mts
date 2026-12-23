// Run by global-setup.ts through tsx: the generated Prisma client is an ES
// module, which Playwright's CommonJS loader can't import.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

// The browser tests buy the sample T-shirt run after run. Top its sizes back up
// (logged as an ADJUSTMENT), so repeated runs don't sell it out and fail.
const PRODUCT_SLUG = process.argv[2]!;
const MIN_STOCK = 20;

process.loadEnvFile(".env");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
try {
  const low = await db.productVariant.findMany({
    where: { product: { slug: PRODUCT_SLUG }, isActive: true, stock: { lt: MIN_STOCK } },
    select: { id: true, stock: true },
  });
  for (const variant of low) {
    const change = MIN_STOCK - variant.stock;
    await db.$transaction([
      db.productVariant.update({ where: { id: variant.id }, data: { stock: { increment: change } } }),
      db.stockMovement.create({ data: { variantId: variant.id, change, reason: "ADJUSTMENT", note: "E2E test top-up" } }),
    ]);
  }
  console.log(`E2E setup: topped up ${low.length} size(s) of ${PRODUCT_SLUG}`);
} finally {
  await db.$disconnect();
}
