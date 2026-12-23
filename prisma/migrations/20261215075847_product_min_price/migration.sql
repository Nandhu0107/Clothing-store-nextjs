-- AlterTable
ALTER TABLE "product" ADD COLUMN     "minPricePaise" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "product_status_minPricePaise_idx" ON "product"("status", "minPricePaise");
