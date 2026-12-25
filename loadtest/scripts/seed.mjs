import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  AnalyticsBucket,
  AuditLog,
  Branding,
  Category,
  Feedback,
  Location,
  MenuPublication,
  Offer,
  Order,
  Product,
  Role,
  Tenant,
  User,
} from "../../api-server/dist/models.js";

const require = createRequire(new URL("../../api-server/package.json", import.meta.url));
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const MONGO_URI = process.env.MONGODB_URI || "";
const TENANT_SLUG = process.env.LOADTEST_TENANT_SLUG || "loadtest-patisserie";
const OWNER_EMAIL = process.env.LOADTEST_OWNER_EMAIL || "loadtest-owner@example.invalid";
const OWNER_PASSWORD = process.env.LOADTEST_OWNER_PASSWORD || "";
const OUTPUT_PATH = process.env.LOADTEST_FIXTURES_OUT || path.resolve("loadtest/fixtures.json");

if (!MONGO_URI) {
  console.error("ERROR: MONGODB_URI is required.");
  process.exit(1);
}
if (process.env.LOADTEST_ALLOW_SEED !== "true") {
  console.error("ERROR: Refusing to seed without LOADTEST_ALLOW_SEED=true.");
  process.exit(1);
}
if (!OWNER_PASSWORD || OWNER_PASSWORD.length < 12) {
  console.error("ERROR: LOADTEST_OWNER_PASSWORD (>= 12 chars) is required.");
  process.exit(1);
}
if (TENANT_SLUG === "waleed-eltantawy") {
  console.error("ERROR: Refusing to seed against production tenant slug 'waleed-eltantawy'.");
  process.exit(1);
}

const localized = (ar, en) => ({ ar, en });

function utcDateDaysAgo(daysAgo) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function deleteExistingSyntheticTenant(slug) {
  const existing = await Tenant.findOne({ slug }).lean();
  if (!existing) return;
  const tenantId = existing._id;
  await Promise.all([
    User.deleteMany({ tenantId }),
    Role.deleteMany({ tenantId }),
    Branding.deleteMany({ tenantId }),
    Category.deleteMany({ tenantId }),
    Product.deleteMany({ tenantId }),
    Location.deleteMany({ tenantId }),
    MenuPublication.deleteMany({ tenantId }),
    Offer.deleteMany({ tenantId }),
    Order.deleteMany({ tenantId }),
    AnalyticsBucket.deleteMany({ tenantId }),
    Feedback.deleteMany({ tenantId }),
    AuditLog.deleteMany({ tenantId }),
  ]);
  await Tenant.deleteOne({ _id: tenantId });
}

async function main() {
  await mongoose.connect(MONGO_URI);
  await deleteExistingSyntheticTenant(TENANT_SLUG);
  // Also ensure synthetic owner email is not orphaned
  await User.deleteMany({ email: OWNER_EMAIL.toLowerCase() });

  const tenant = await Tenant.create({
    name: localized("متجر اختبار الأداء الاصطناعي", "Synthetic Loadtest Patisserie"),
    slug: TENANT_SLUG,
    status: "active",
    defaultLocale: "ar",
    supportedLocales: ["ar", "en"],
    currency: "EGP",
    orderingWhatsapp: "201000000001",
    socialLinks: {
      facebook: "https://example.invalid/fb",
      instagram: "https://example.invalid/ig",
    },
    workingHours: {
      enabled: false,
      timezone: "Africa/Cairo",
      openTime: "00:00",
      closeTime: "23:59",
      days: [0, 1, 2, 3, 4, 5, 6],
    },
    deliverySettings: {
      feeMode: "fixed",
      fixedFee: 25,
      note: localized("توصيل تجريبي", "Synthetic delivery"),
    },
  });

  const passwordHash = await bcrypt.hash(OWNER_PASSWORD, 10);
  await User.create({
    tenantId: tenant._id,
    name: "Loadtest Owner",
    email: OWNER_EMAIL.toLowerCase(),
    passwordHash,
    role: "owner",
    active: true,
    mustChangePassword: false,
    tokenVersion: 0,
  });

  await Branding.create({
    tenantId: tenant._id,
    businessName: tenant.name,
    slogan: localized("بيانات اختبار اصطناعية", "Synthetic benchmark fixtures"),
    logo: "/logo.png",
    primaryColor: "#186462",
    secondaryColor: "#cd914d",
    backgroundColor: "#fbf7ef",
    arabicFont: "Cairo",
    englishFont: "Inter",
    cardStyle: "soft",
    layout: "grid",
    showProductImages: true,
    showSmartBadges: true,
  });

  const categoryDefs = Array.from({ length: 8 }, (_, idx) => ({
    tenantId: tenant._id,
    name: localized(`قسم تجريبي ${idx + 1}`, `Synthetic Category ${idx + 1}`),
    description: localized("وصف قسم اصطناعي لاختبار الأداء", "Synthetic category description for load testing"),
    image: "/products/oriental-sweets.jpg",
    sortOrder: idx,
    visible: true,
  }));
  const categories = await Category.insertMany(categoryDefs);

  const productDocs = [];
  for (let c = 0; c < categories.length; c += 1) {
    for (let p = 0; p < 6; p += 1) {
      const idx = c * 6 + p + 1;
      const isKg = p === 1;
      const hasDiscount = p % 3 === 0;
      const oldPrice = hasDiscount ? 120 + idx * 5 : undefined;
      const basePrice = hasDiscount ? Number((oldPrice * 0.85).toFixed(2)) : 55 + idx * 4;
      productDocs.push({
        tenantId: tenant._id,
        categoryId: categories[c]._id,
        slug: `synthetic-item-${idx}`,
        name: localized(`منتج تجريبي ${idx}`, `Synthetic Product ${idx}`),
        description: localized(
          "وصف اصطناعي للمنتج يستخدم فقط في اختبارات التحميل والأداء.",
          "Synthetic product description used exclusively for load testing.",
        ),
        image: "/products/cakes.jpg",
        salesUnit: isKg ? "kg" : "piece",
        basePrice,
        oldPrice,
        discount: hasDiscount ? { type: "percentage", value: 15 } : { type: "none", value: 0 },
        available: true,
        featured: p === 0,
        tags: [],
        variantGroups: p === 0
          ? [
              {
                name: localized("الحجم", "Size"),
                type: "single",
                required: true,
                choices: [
                  { name: localized("صغير", "Small"), priceDelta: 0 },
                  { name: localized("وسط", "Medium"), priceDelta: 25 },
                  { name: localized("كبير", "Large"), priceDelta: 50 },
                ],
              },
            ]
          : [],
        extraGroups: p === 2
          ? [
              {
                name: localized("إضافات", "Extras"),
                type: "multi",
                required: false,
                choices: [
                  { name: localized("صوص شوكولاتة", "Chocolate Sauce"), priceDelta: 15 },
                  { name: localized("مكسرات", "Nuts"), priceDelta: 20 },
                ],
              },
            ]
          : [],
        sortOrder: p,
      });
    }
  }
  const products = await Product.insertMany(productDocs);
  const mutableProduct = await Product.create({
    tenantId: tenant._id,
    categoryId: categories[0]._id,
    slug: "loadtest-mutable-product",
    name: localized("منتج تحديث تجريبي", "Loadtest Mutable Product"),
    description: localized("منتج مخصص لتحديثات لوحة التحكم الآمنة", "Dedicated product for safe dashboard PATCH benchmarks"),
    image: "/products/bakery.jpg",
    salesUnit: "piece",
    basePrice: 75,
    discount: { type: "none", value: 0 },
    available: true,
    featured: false,
    sortOrder: 999,
  });

  await Location.insertMany([
    {
      tenantId: tenant._id,
      label: localized("الفرع التجريبي 1", "Synthetic Branch 1"),
      address: localized("شارع الاختبار 1", "1 Benchmark St"),
      phone: "01000000001",
      openingHours: localized("يومياً 9 ص - 12 م", "Daily 9 AM - 12 AM"),
      sortOrder: 0,
      visible: true,
    },
    {
      tenantId: tenant._id,
      label: localized("الفرع التجريبي 2", "Synthetic Branch 2"),
      address: localized("شارع الاختبار 2", "2 Benchmark St"),
      phone: "01000000002",
      openingHours: localized("يومياً 9 ص - 12 م", "Daily 9 AM - 12 AM"),
      sortOrder: 1,
      visible: true,
    },
    {
      tenantId: tenant._id,
      label: localized("الفرع التجريبي 3", "Synthetic Branch 3"),
      address: localized("شارع الاختبار 3", "3 Benchmark St"),
      phone: "01000000003",
      openingHours: localized("يومياً 9 ص - 12 م", "Daily 9 AM - 12 AM"),
      sortOrder: 2,
      visible: true,
    },
  ]);

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 3600_000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 3600_000);
  const offerProducts = products.filter((p) => !p.variantGroups || p.variantGroups.length === 0).slice(0, 8);
  const offers = await Offer.insertMany(
    Array.from({ length: 4 }, (_, idx) => {
      const p1 = offerProducts[idx * 2];
      const p2 = offerProducts[idx * 2 + 1];
      return {
        tenantId: tenant._id,
        title: localized(`عرض تجريبي ${idx + 1}`, `Synthetic Offer ${idx + 1}`),
        description: localized("عرض اصطناعي لاختبار الأداء", "Synthetic promotional offer"),
        badge: localized("خصم 15%", "15% OFF"),
        image: "/products/seasonal-offers.jpg",
        discount: { type: "percentage", value: 15 },
        items: [
          { productId: p1._id, quantity: 1, choices: [], note: "" },
          { productId: p2._id, quantity: 1, choices: [], note: "" },
        ],
        validFrom: yesterday,
        validTo: in30Days,
        active: true,
        sortOrder: idx,
      };
    }),
  );

  // Seed 40 historical orders over the last 14 days for realistic analytics & smart badges
  const statuses = ["confirmed", "confirmed", "whatsapp_opened", "cancelled"];
  const historicalOrders = Array.from({ length: 40 }, (_, idx) => {
    const prod = offerProducts[idx % offerProducts.length];
    const createdAt = new Date(now.getTime() - (idx % 14) * 24 * 3600_000);
    return {
      tenantId: tenant._id,
      attemptId: `seed-historical-order-${idx + 1}`,
      reference: `LT-SEED-${String(idx + 1).padStart(4, "0")}`,
      locale: idx % 2 === 0 ? "ar" : "en",
      status: statuses[idx % statuses.length],
      items: [
        {
          productId: prod._id,
          name: prod.name,
          salesUnit: prod.salesUnit,
          quantity: 1,
          basePrice: prod.basePrice,
          unitPrice: prod.basePrice,
          regularLineTotal: prod.basePrice,
          discountAmount: 0,
          lineTotal: prod.basePrice,
          note: "",
          choices: [],
        },
      ],
      deliveryFee: 25,
      total: prod.basePrice + 25,
      orderNote: "[SEED] Historical benchmark order",
      whatsappUrl: "https://wa.me/201000000001?text=seed",
      createdAt,
      updatedAt: createdAt,
    };
  });
  await Order.insertMany(historicalOrders);

  // Seed 30 analytics buckets over the last 14 days
  const bucketDocs = [];
  for (let d = 0; d < 14; d += 1) {
    const bucketDate = utcDateDaysAgo(d);
    bucketDocs.push({
      tenantId: tenant._id,
      bucketDate,
      type: "menu_view",
      productId: null,
      count: 40 + d * 3,
    });
    const prod = products[d % products.length];
    bucketDocs.push({
      tenantId: tenant._id,
      bucketDate,
      type: "product_view",
      productId: prod._id,
      count: 12 + (d % 5) * 4,
    });
  }
  await AnalyticsBucket.insertMany(bucketDocs);

  // Seed 25 feedback docs (10 approved for public menu)
  const ratings = ["better", "better", "same", "worse"];
  const feedbackDocs = Array.from({ length: 25 }, (_, idx) => ({
    tenantId: tenant._id,
    rating: ratings[idx % ratings.length],
    comment: `Synthetic benchmark review #${idx + 1}`,
    contactName: "",
    contactPhone: "",
    locale: idx % 2 === 0 ? "ar" : "en",
    allowPublicReview: idx < 10,
    approvedForPublic: idx < 10,
    approvedAt: idx < 10 ? now : null,
  }));
  await Feedback.insertMany(feedbackDocs);

  await MenuPublication.create({
    tenantId: tenant._id,
    status: "published",
    publishedAt: now,
    version: 1,
    cacheVersion: 0,
  });

  // Ensure indexes are built before load testing starts
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    Category.syncIndexes(),
    Product.syncIndexes(),
    Location.syncIndexes(),
    Offer.syncIndexes(),
    Order.syncIndexes(),
    AnalyticsBucket.syncIndexes(),
    Feedback.syncIndexes(),
    AuditLog.syncIndexes(),
  ]);

  // Write non-secret fixture manifest for k6
  const simpleProductIds = products
    .filter((p) => p.salesUnit === "piece" && (!p.variantGroups || p.variantGroups.length === 0))
    .slice(0, 12)
    .map((p) => String(p._id));

  const manifest = {
    tenantSlug: TENANT_SLUG,
    tenantId: String(tenant._id),
    ownerEmail: OWNER_EMAIL.toLowerCase(),
    sampleProductIds: simpleProductIds,
    mutableProductId: String(mutableProduct._id),
    sampleCategoryId: String(categories[0]._id),
    sampleOfferId: String(offers[0]._id),
    seededCounts: {
      categories: categories.length,
      products: products.length + 1,
      offers: offers.length,
      historicalOrders: historicalOrders.length,
      analyticsBuckets: bucketDocs.length,
      feedback: feedbackDocs.length,
    },
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(manifest, null, 2));
  console.log(`Seeded synthetic tenant '${TENANT_SLUG}' (${products.length + 1} products, ${offers.length} offers, ${historicalOrders.length} orders).`);
  console.log(`Fixture manifest written to ${OUTPUT_PATH}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
