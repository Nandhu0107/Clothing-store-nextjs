import "server-only";
import { db } from "@/lib/db";
import { sizeRank } from "@/lib/catalog/sizes";
import { minActivePrice } from "@/lib/catalog/variants";
import type { ProductInput } from "@/lib/validators/catalog";

export class ProductSaveError extends Error {}

/**
 * Creates or updates a product with its variants and images in one
 * transaction. Stock is applied as a change (new − loaded value) so a sale
 * that happened while the editor was open isn't overwritten. Every stock
 * change is written to StockMovement.
 */
export async function saveProduct(input: ProductInput, adminId: string): Promise<string> {
  return db.$transaction(async (tx) => {
    // ── Uniqueness checks with friendly messages ──
    const slugOwner = await tx.product.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (slugOwner && slugOwner.id !== input.id) {
      throw new ProductSaveError(`Another product already uses the URL "${input.slug}".`);
    }
    const skuClash = await tx.productVariant.findFirst({
      where: {
        sku: { in: input.variants.map((v) => v.sku), mode: "insensitive" },
        ...(input.id && { productId: { not: input.id } }),
      },
      select: { sku: true, product: { select: { name: true } } },
    });
    if (skuClash) {
      throw new ProductSaveError(`SKU ${skuClash.sku} is already used by "${skuClash.product.name}".`);
    }

    // ── Product ──
    const fields = {
      name: input.name,
      slug: input.slug,
      description: input.description,
      brand: input.brand,
      material: input.material,
      careInstructions: input.careInstructions,
      fit: input.fit,
      gender: input.gender,
      status: input.status,
      hsnCode: input.hsnCode,
      gstRateBps: input.gstRateBps,
      isFeatured: input.isFeatured,
      categoryId: input.categoryId,
      sizeChartId: input.sizeChartId,
      minPricePaise: minActivePrice(input.variants),
    };
    const collections = input.collectionIds.map((id) => ({ id }));

    let productId: string;
    if (input.id) {
      const exists = await tx.product.findUnique({ where: { id: input.id }, select: { id: true } });
      if (!exists) throw new ProductSaveError("This product no longer exists.");
      await tx.product.update({
        where: { id: input.id },
        data: { ...fields, collections: { set: collections } },
      });
      productId = input.id;
    } else {
      const created = await tx.product.create({
        data: { ...fields, collections: { connect: collections } },
        select: { id: true },
      });
      productId = created.id;
    }

    // ── Variants ──
    const existing = await tx.productVariant.findMany({
      where: { productId },
      select: {
        id: true,
        size: true,
        color: true,
        stock: true,
        _count: { select: { orderItems: true } },
      },
    });
    const existingById = new Map(existing.map((v) => [v.id, v]));
    const existingByCombo = new Map(
      existing.map((v) => [`${v.color.toLowerCase()}|${v.size.toLowerCase()}`, v]),
    );
    const keptIds = new Set<string>();

    // Free up SKUs of rows being removed/renamed first, to avoid unique clashes.
    const incomingIds = new Set(input.variants.map((v) => v.id).filter(Boolean));
    for (const v of existing) {
      if (!incomingIds.has(v.id)) {
        await tx.productVariant.update({
          where: { id: v.id },
          data: { sku: `__tmp_${v.id}` },
        });
      }
    }

    for (const v of input.variants) {
      const match =
        (v.id && existingById.get(v.id)) ||
        existingByCombo.get(`${v.color.toLowerCase()}|${v.size.toLowerCase()}`);
      const data = {
        sku: v.sku,
        size: v.size,
        color: v.color,
        colorHex: v.colorHex,
        position: Math.round(sizeRank(v.size)),
        pricePaise: v.pricePaise,
        mrpPaise: v.mrpPaise,
        weightGrams: v.weightGrams,
        isActive: v.isActive,
      };

      if (match) {
        keptIds.add(match.id);
        // Same row as loaded: apply the change the admin made. A row removed
        // and re-added in the editor (matched by colour/size): the typed
        // value is the new stock.
        const delta =
          v.id === match.id ? v.stock - v.originalStock : v.stock - match.stock;
        await tx.productVariant.update({
          where: { id: match.id },
          data: { ...data, ...(delta !== 0 && { stock: { increment: delta } }) },
        });
        if (delta !== 0) {
          await tx.stockMovement.create({
            data: {
              variantId: match.id,
              change: delta,
              reason: delta > 0 ? "RESTOCK" : "ADJUSTMENT",
              note: "Edited in product editor",
              createdBy: adminId,
            },
          });
        }
      } else {
        const created = await tx.productVariant.create({
          data: { ...data, productId, stock: v.stock },
          select: { id: true },
        });
        keptIds.add(created.id);
        if (v.stock > 0) {
          await tx.stockMovement.create({
            data: {
              variantId: created.id,
              change: v.stock,
              reason: "RESTOCK",
              note: "Opening stock",
              createdBy: adminId,
            },
          });
        }
      }
    }

    // Removed rows: delete, unless already ordered (then just hide them).
    for (const v of existing) {
      if (keptIds.has(v.id)) continue;
      if (v._count.orderItems > 0) {
        await tx.productVariant.update({
          where: { id: v.id },
          data: { isActive: false, sku: `${v.id}-retired` },
        });
      } else {
        await tx.productVariant.delete({ where: { id: v.id } });
      }
    }

    // Stock can't go below zero (e.g. reduced while orders took the last units).
    const negative = await tx.productVariant.findFirst({
      where: { productId, stock: { lt: 0 } },
      select: { color: true, size: true },
    });
    if (negative) {
      throw new ProductSaveError(
        `Stock for ${negative.color} / ${negative.size} would go below zero — it may have just sold. Reload and try again.`,
      );
    }

    // ── Images ──
    const existingImages = await tx.productImage.findMany({
      where: { productId },
      select: { id: true },
    });
    const keepImageIds = new Set(input.images.map((i) => i.id).filter(Boolean));
    await tx.productImage.deleteMany({
      where: {
        productId,
        id: { in: existingImages.map((i) => i.id).filter((id) => !keepImageIds.has(id)) },
      },
    });
    for (const [position, image] of input.images.entries()) {
      const data = {
        url: image.url,
        alt: image.alt,
        color: image.color,
        width: image.width,
        height: image.height,
        position,
      };
      if (image.id && existingImages.some((i) => i.id === image.id)) {
        await tx.productImage.update({ where: { id: image.id }, data });
      } else {
        await tx.productImage.create({ data: { ...data, productId } });
      }
    }

    return productId;
  }, { maxWait: 5_000, timeout: 30_000 });
}

/** Deletes a product that has never been ordered. */
export async function deleteProduct(id: string): Promise<void> {
  const ordered = await db.orderItem.count({ where: { variant: { productId: id } } });
  if (ordered > 0) {
    throw new ProductSaveError("This product has orders, so it can't be deleted. Archive it instead.");
  }
  await db.product.delete({ where: { id } });
}
