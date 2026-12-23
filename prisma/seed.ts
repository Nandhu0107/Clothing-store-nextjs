// Seeds sample data for local development. Safe to run more than once.
//   npm run db:seed
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { auth } from "@/lib/auth";
import { sizeRank } from "@/lib/catalog/sizes";
import { minActivePrice } from "@/lib/catalog/variants";
import { db } from "@/lib/db";

const TOP_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const WAIST_SIZES = ["28", "30", "32", "34", "36"];

type SeedProduct = {
  name: string;
  slug: string;
  category: string;
  description: string;
  material: string;
  fit: string;
  gender: "MEN" | "WOMEN";
  hsnCode: string;
  pricePaise: number;
  mrpPaise: number;
  sizes: string[];
  // photo: a file in prisma/sample-photos shown for that colour.
  colors: { name: string; hex: string; code: string; photo?: string }[];
  collections: string[];
  sizeChart?: string;
};

const PRODUCTS: SeedProduct[] = [
  {
    name: "Classic Crew Neck T-Shirt",
    slug: "classic-crew-neck-t-shirt",
    category: "men-t-shirts",
    description: "Soft, breathable everyday tee in 180 GSM combed cotton.",
    material: "100% cotton",
    fit: "Regular fit",
    gender: "MEN",
    hsnCode: "6109",
    pricePaise: 59900,
    mrpPaise: 99900,
    sizes: TOP_SIZES,
    colors: [
      { name: "Black", hex: "#111111", code: "BLK", photo: "tee-black.jpg" },
      { name: "White", hex: "#f5f5f5", code: "WHT", photo: "tee-white.jpg" },
      { name: "Navy", hex: "#1e2a4a", code: "NVY", photo: "tee-navy.jpg" },
    ],
    collections: ["new-arrivals", "bestsellers"],
    sizeChart: "Men's tops",
  },
  {
    name: "Oxford Button-Down Shirt",
    slug: "oxford-button-down-shirt",
    category: "men-shirts",
    description: "A wardrobe staple in a sturdy Oxford weave.",
    material: "100% cotton",
    fit: "Slim fit",
    gender: "MEN",
    hsnCode: "6205",
    pricePaise: 129900,
    mrpPaise: 199900,
    sizes: TOP_SIZES.slice(1),
    colors: [
      { name: "Sky Blue", hex: "#a7c7e7", code: "SKY", photo: "shirt-sky-blue.jpg" },
      { name: "White", hex: "#f5f5f5", code: "WHT", photo: "shirt-white.jpg" },
    ],
    collections: ["new-arrivals"],
    sizeChart: "Men's tops",
  },
  {
    name: "Slim Stretch Jeans",
    slug: "slim-stretch-jeans",
    category: "men-jeans",
    description: "Mid-rise slim jeans with a touch of stretch for comfort.",
    material: "98% cotton, 2% elastane",
    fit: "Slim fit",
    gender: "MEN",
    hsnCode: "6203",
    pricePaise: 179900,
    mrpPaise: 249900,
    sizes: WAIST_SIZES,
    colors: [
      { name: "Indigo", hex: "#2b3a67", code: "IND", photo: "jeans-indigo.jpg" },
      { name: "Charcoal", hex: "#3b3b3b", code: "CHR", photo: "jeans-charcoal.jpg" },
    ],
    collections: ["bestsellers"],
  },
  {
    name: "Printed Cotton Kurta",
    slug: "printed-cotton-kurta",
    category: "women-kurtas",
    description: "Straight-cut kurta with a block print, perfect for every day.",
    material: "100% cotton",
    fit: "Straight fit",
    gender: "WOMEN",
    hsnCode: "6204",
    pricePaise: 89900,
    mrpPaise: 149900,
    sizes: TOP_SIZES,
    colors: [
      { name: "Mustard", hex: "#d4a017", code: "MUS", photo: "kurta-mustard.jpg" },
      { name: "Teal", hex: "#167d7f", code: "TEA", photo: "kurta-teal.jpg" },
    ],
    collections: ["new-arrivals", "bestsellers"],
    sizeChart: "Women's tops",
  },
  {
    name: "Ribbed Knit Top",
    slug: "ribbed-knit-top",
    category: "women-tops",
    description: "Fitted ribbed top that pairs with everything.",
    material: "95% viscose, 5% elastane",
    fit: "Fitted",
    gender: "WOMEN",
    hsnCode: "6106",
    pricePaise: 69900,
    mrpPaise: 99900,
    sizes: TOP_SIZES.slice(0, 5),
    colors: [
      { name: "Rose", hex: "#e8a0a8", code: "RSE", photo: "top-rose.jpg" },
      { name: "Black", hex: "#111111", code: "BLK", photo: "top-black.jpg" },
      { name: "Cream", hex: "#f3e9d2", code: "CRM", photo: "top-cream.jpg" },
    ],
    collections: ["new-arrivals"],
    sizeChart: "Women's tops",
  },
  {
    name: "Tiered Midi Dress",
    slug: "tiered-midi-dress",
    category: "women-dresses",
    description: "Flowy tiered midi dress in lightweight rayon.",
    material: "100% rayon",
    fit: "Relaxed fit",
    gender: "WOMEN",
    hsnCode: "6204",
    pricePaise: 149900,
    mrpPaise: 229900,
    sizes: TOP_SIZES.slice(0, 5),
    colors: [{ name: "Olive", hex: "#6b7a3a", code: "OLV", photo: "dress-olive.jpg" }],
    collections: ["new-arrivals"],
    sizeChart: "Women's tops",
  },
];

const CATEGORIES = [
  { name: "Men", slug: "men", position: 0, children: [
    { name: "T-Shirts", slug: "men-t-shirts" },
    { name: "Shirts", slug: "men-shirts" },
    { name: "Jeans", slug: "men-jeans" },
  ] },
  { name: "Women", slug: "women", position: 1, children: [
    { name: "Kurtas", slug: "women-kurtas" },
    { name: "Tops", slug: "women-tops" },
    { name: "Dresses", slug: "women-dresses" },
  ] },
];

const SIZE_CHARTS = [
  {
    name: "Men's tops",
    data: {
      columns: ["Size", "Chest (in)", "Length (in)", "Shoulder (in)"],
      rows: [
        ["XS", "36", "26", "16.5"],
        ["S", "38", "27", "17"],
        ["M", "40", "28", "17.5"],
        ["L", "42", "29", "18"],
        ["XL", "44", "30", "18.5"],
        ["XXL", "46", "31", "19"],
      ],
    },
  },
  {
    name: "Women's tops",
    data: {
      columns: ["Size", "Bust (in)", "Waist (in)", "Length (in)"],
      rows: [
        ["XS", "32", "26", "24"],
        ["S", "34", "28", "25"],
        ["M", "36", "30", "26"],
        ["L", "38", "32", "27"],
        ["XL", "40", "34", "28"],
        ["XXL", "42", "36", "29"],
      ],
    },
  },
];

const SETTINGS: Record<string, unknown> = {
  storeName: process.env.NEXT_PUBLIC_STORE_NAME || "Your Store",
  gstin: "",
  freeShippingThresholdPaise: 99900,
  flatShippingFeePaise: 9900,
  codEnabled: true,
  codMaxOrderPaise: 500000,
  codFeePaise: 0,
  returnWindowDays: 7,
  // Sample business details for local development, so delivery checks, invoices
  // and policy pages work. Replace them in Admin → Settings before launch.
  "business.legalName": "Sample Clothing Co.",
  "business.storeState": "Karnataka",
  "business.address": "12, MG Road, Bengaluru, Karnataka 560001",
  "business.contactEmail": "care@example.com",
  "business.contactPhone": "+91 98765 43210",
  "business.grievanceOfficer": "Store Manager",
  "business.pickupPincode": "560001",
};

// Deterministic "random" stock so re-running the seed gives the same numbers.
function stockFor(sku: string): number {
  let hash = 0;
  for (const ch of sku) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  const stock = hash % 25;
  return stock < 3 ? 0 : stock; // some sizes sold out, for testing
}

async function seedCategories() {
  for (const parent of CATEGORIES) {
    const p = await db.category.upsert({
      where: { slug: parent.slug },
      update: { name: parent.name, position: parent.position },
      create: { name: parent.name, slug: parent.slug, position: parent.position },
    });
    for (const [i, child] of parent.children.entries()) {
      await db.category.upsert({
        where: { slug: child.slug },
        update: { name: child.name, parentId: p.id, position: i },
        create: { name: child.name, slug: child.slug, parentId: p.id, position: i },
      });
    }
  }

  for (const [i, c] of [
    { name: "New Arrivals", slug: "new-arrivals" },
    { name: "Bestsellers", slug: "bestsellers" },
  ].entries()) {
    await db.collection.upsert({
      where: { slug: c.slug },
      update: { name: c.name, position: i },
      create: { ...c, position: i },
    });
  }
}

async function seedSizeCharts() {
  const ids = new Map<string, string>();
  for (const chart of SIZE_CHARTS) {
    const existing = await db.sizeChart.findFirst({ where: { name: chart.name } });
    const saved = existing
      ? await db.sizeChart.update({ where: { id: existing.id }, data: { data: chart.data } })
      : await db.sizeChart.create({ data: chart });
    ids.set(chart.name, saved.id);
  }
  return ids;
}

async function seedProducts(sizeChartIds: Map<string, string>) {
  for (const item of PRODUCTS) {
    const category = await db.category.findUniqueOrThrow({
      where: { slug: item.category },
    });
    const productData = {
      name: item.name,
      description: item.description,
      material: item.material,
      fit: item.fit,
      gender: item.gender,
      hsnCode: item.hsnCode,
      gstRateBps: 500,
      status: "ACTIVE" as const,
      categoryId: category.id,
      sizeChartId: item.sizeChart ? sizeChartIds.get(item.sizeChart) : null,
      collections: { set: item.collections.map((slug) => ({ slug })) },
    };
    const product = await db.product.upsert({
      where: { slug: item.slug },
      update: productData,
      create: {
        ...productData,
        slug: item.slug,
        collections: { connect: item.collections.map((slug) => ({ slug })) },
      },
    });

    const prefix = item.slug
      .split("-")
      .map((w) => w[0]!.toUpperCase())
      .join("");
    for (const color of item.colors) {
      for (const size of item.sizes) {
        const position = Math.round(sizeRank(size));
        const sku = `${prefix}-${color.code}-${size}`;
        const variantData = {
          productId: product.id,
          size,
          color: color.name,
          colorHex: color.hex,
          position,
          pricePaise: item.pricePaise,
          mrpPaise: item.mrpPaise,
        };
        await db.productVariant.upsert({
          where: { sku },
          // Don't overwrite stock on re-runs; it may have been changed by hand.
          update: variantData,
          create: { ...variantData, sku, stock: stockFor(sku) },
        });
      }
    }

    const variants = await db.productVariant.findMany({
      where: { productId: product.id },
      select: { pricePaise: true, isActive: true },
    });
    await db.product.update({
      where: { id: product.id },
      data: { minPricePaise: minActivePrice(variants) },
    });
  }
}

async function seedSettings() {
  for (const [key, value] of Object.entries(SETTINGS)) {
    await db.storeSetting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as never },
    });
  }
}

// Home page banners: the first is the large hero, the rest are tiles.
const BANNERS = [
  {
    photo: "banner-store.jpg",
    title: "New season arrivals",
    subtitle: "Everyday clothing for men and women, in sizes XS to XXL.",
    linkUrl: "/collections/new-arrivals",
  },
  {
    photo: "banner-shirts.jpg",
    title: "Shirts for every day",
    subtitle: "Oxford and casual shirts for men.",
    linkUrl: "/c/men-shirts",
  },
  {
    photo: "banner-women.jpg",
    title: "Tops and kurtas",
    subtitle: "Easy pieces for women, for work and weekends.",
    linkUrl: "/c/women",
  },
];

// Sample photos (free Pexels photos; see prisma/sample-photos/CREDITS.md).
// Stored like an admin upload: WebP under UPLOAD_DIR, served from /media/.
// lib/storage.ts can't be imported here (it is server-only), so this writes
// to the same folder directly. Once storage moves to Cloudinary or R2, add
// photos through the admin instead.
const PHOTO_DIR = path.resolve("prisma/sample-photos");
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");

async function storePhoto(file: string, folder: "products" | "banners") {
  const { data, info } = await sharp(await readFile(path.join(PHOTO_DIR, file)))
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  const key = `${folder}/${randomUUID()}.webp`;
  await mkdir(path.join(UPLOAD_DIR, folder), { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, key), data, { flag: "wx" });
  return { url: `/media/${key}`, width: info.width, height: info.height };
}

/** Adds a photo per colour to sample products that have none yet. */
async function seedProductPhotos() {
  let added = 0;
  for (const item of PRODUCTS) {
    const product = await db.product.findUniqueOrThrow({
      where: { slug: item.slug },
      select: { id: true, _count: { select: { images: true } } },
    });
    if (product._count.images > 0) continue; // keep photos added by hand
    for (const [position, color] of item.colors.entries()) {
      if (!color.photo) continue;
      const photo = await storePhoto(color.photo, "products");
      await db.productImage.create({
        data: {
          productId: product.id,
          ...photo,
          alt: `${item.name} in ${color.name}`,
          color: color.name,
          position,
        },
      });
      added++;
    }
  }
  return added;
}

/** Adds the sample banners when the store has none. */
async function seedBanners() {
  if ((await db.banner.count()) > 0) return 0;
  for (const [position, { photo, ...banner }] of BANNERS.entries()) {
    const { url } = await storePhoto(photo, "banners");
    await db.banner.create({ data: { ...banner, imageUrl: url, position } });
  }
  return BANNERS.length;
}

// A welcome coupon to try checkout with: 10% off (up to ₹300) on ₹499+, once per shopper.
async function seedCoupons() {
  await db.coupon.upsert({
    where: { code: "WELCOME10" },
    update: {},
    create: {
      code: "WELCOME10",
      description: "10% off your first order",
      type: "PERCENT",
      value: 10,
      minOrderPaise: 49900,
      maxDiscountPaise: 30000,
      perUserLimit: 1,
    },
  });
}

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("• Skipping admin: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env");
    return;
  }

  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await auth.api.signUpEmail({ body: { email, password, name: "Store Admin" } });
    user = await db.user.findUniqueOrThrow({ where: { email } });
    console.log(`• Created admin account ${email}`);
  }
  if (user.role !== "admin") {
    await db.user.update({ where: { id: user.id }, data: { role: "admin" } });
    console.log(`• Gave ${email} the admin role`);
  }
}

async function main() {
  await seedCategories();
  console.log("• Categories and collections");
  const sizeChartIds = await seedSizeCharts();
  console.log("• Size charts");
  await seedProducts(sizeChartIds);
  console.log(`• ${PRODUCTS.length} products with variants`);
  console.log(`• ${await seedProductPhotos()} product photos and ${await seedBanners()} banners added`);
  await seedSettings();
  await seedCoupons();
  console.log("• Store settings and the WELCOME10 coupon");
  await seedAdmin();
}

main()
  .then(() => console.log("Seed complete."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
