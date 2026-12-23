import type { Metadata } from "next";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/page-header";
import {
  ProductEditor,
  type ProductEditorInitial,
} from "@/components/admin/product-editor/product-editor";
import { requireAdmin } from "@/lib/session";
import {
  getProductEditorOptions,
  getProductForEditor,
  type ProductForEditor,
} from "@/server/admin/catalog";

export const metadata: Metadata = { title: "Edit product" };

function toEditorProduct(p: ProductForEditor): ProductEditorInitial {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    brand: p.brand,
    material: p.material,
    careInstructions: p.careInstructions,
    fit: p.fit,
    gender: p.gender,
    status: p.status,
    hsnCode: p.hsnCode,
    gstRateBps: p.gstRateBps,
    isFeatured: p.isFeatured,
    categoryId: p.categoryId,
    sizeChartId: p.sizeChartId,
    collectionIds: p.collections.map((c) => c.id),
    hasOrders: p.hasOrders,
    // Retired variants (kept only for old orders) are not edited here.
    variants: p.variants
      .filter((v) => !v.sku.endsWith("-retired"))
      .map((v) => ({
        id: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        colorHex: v.colorHex,
        pricePaise: v.pricePaise,
        mrpPaise: v.mrpPaise,
        stock: v.stock,
        originalStock: v.stock,
        weightGrams: v.weightGrams,
        isActive: v.isActive,
      })),
    images: p.images.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt,
      color: img.color,
      width: img.width,
      height: img.height,
    })),
  };
}

// The admin check and data load stream in below the shared admin layout,
// so navigating between admin pages shows the skeleton straight away.
export default function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <EditProductPageContent {...props} />
    </Suspense>
  );
}

async function EditProductPageContent({ params }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [product, options] = await Promise.all([
    getProductForEditor(id),
    getProductEditorOptions(),
  ]);
  if (!product) notFound();

  return (
    <div className="flex max-w-7xl flex-col gap-2">
      <AdminPageHeader title={product.name} back={{ href: "/admin/products", label: "Products" }} />
      {/* Remounts with fresh data after each save. */}
      <ProductEditor
        key={product.updatedAt.toISOString()}
        product={toEditorProduct(product)}
        options={options}
      />
    </div>
  );
}
