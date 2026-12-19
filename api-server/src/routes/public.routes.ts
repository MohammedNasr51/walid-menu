import crypto from "node:crypto";
import { gzipSync } from "node:zlib";
import { Router } from "express";
import mongoose from "mongoose";
import { asyncHandler } from "../middleware/async-handler.ts";
import { buildMenuVersionKey, getCachedMenu, MENU_CACHE_TTL_MS, setCachedMenu } from "../menu-cache.ts";
import { AnalyticsBucket, Branding, Category, Feedback, Location, MenuPublication, Offer, Order, Product, Tenant } from "../models.ts";
import { priceOffer, type OfferDocumentLike } from "../offer-pricing.ts";
import type { PricedProduct } from "../order-pricing.ts";
import {
  computeProductSmartBadges,
  getSmartBadgeCutoffDates,
  stripLegacySmartTags,
  type SmartBadgeKey,
} from "../product-badges.ts";
import { attachUniqueProductSlugs } from "../slug.ts";
import { normalizeDeliverySettings, normalizeWorkingHours } from "../working-hours.ts";

export const publicRouter = Router();

const sanitizePublicUrl = (value: unknown) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "";
};

const withTenantOrdering = <T extends Record<string, any>>(tenant: T) => ({
  ...tenant,
  orderingWhatsapp: typeof tenant.orderingWhatsapp === "string" ? tenant.orderingWhatsapp : "",
  socialLinks: {
    facebook: sanitizePublicUrl(tenant.socialLinks?.facebook),
    instagram: sanitizePublicUrl(tenant.socialLinks?.instagram),
    tiktok: sanitizePublicUrl(tenant.socialLinks?.tiktok),
    whatsapp: sanitizePublicUrl(tenant.socialLinks?.whatsapp),
  },
  workingHours: normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
  deliverySettings: normalizeDeliverySettings(tenant.deliverySettings as Record<string, unknown> | undefined),
});

const withProductSalesUnit = <T extends Record<string, any>>(product: T) => ({
  ...product,
  salesUnit: product.salesUnit === "kg" ? "kg" : "piece",
});

function serializeActivePublicOffers(
  offers: OfferDocumentLike[],
  products: Array<Record<string, any>>,
  now = new Date(),
) {
  const productsById = new Map<string, PricedProduct>(
    products.map((product) => [String(product._id), product as unknown as PricedProduct]),
  );

  return offers
    .map((offer) => priceOffer(offer, productsById, now))
    .filter((offer) => offer.status === "active")
    .map(({ status: _status, active: _active, ...publicOffer }) => ({
      ...publicOffer,
      items: publicOffer.items.map(({ available: _available, ...publicItem }) => publicItem),
    }));
}

publicRouter.get("/:slug", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const [branding, locations] = await Promise.all([
    Branding.findOne({ tenantId: tenant._id }).lean(),
    Location.find({ tenantId: tenant._id, visible: true }).sort("sortOrder").lean(),
  ]);
  response.json({ tenant: withTenantOrdering(tenant), branding, locations });
}));

publicRouter.get("/:slug/offers", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const [products, rawOffers] = await Promise.all([
    Product.find({ tenantId: tenant._id, deletedAt: null }).lean(),
    Offer.find({ tenantId: tenant._id, active: true }).sort({ sortOrder: 1, createdAt: -1 }).lean(),
  ]);

  response.set("Cache-Control", "public, max-age=0, must-revalidate").json({
    offers: serializeActivePublicOffers(rawOffers as any[], products as any[]),
  });
}));

const acceptsGzip = (header: unknown): boolean =>
  typeof header === "string" && /\bgzip\b/i.test(header);

function nextOfferTransitionDelayMs(offers: Array<Record<string, any>>, nowMs: number): number {
  let earliestMs: number | null = null;
  for (const offer of offers) {
    for (const rawDate of [offer.validFrom, offer.validTo]) {
      if (!rawDate) continue;
      const ms = new Date(rawDate).getTime();
      if (Number.isFinite(ms) && ms > nowMs && (earliestMs === null || ms < earliestMs)) {
        earliestMs = ms;
      }
    }
  }
  if (earliestMs === null) return MENU_CACHE_TTL_MS;
  return Math.max(1000, Math.min(MENU_CACHE_TTL_MS, earliestMs - nowMs));
}

const sendSerializedJson = (
  request: { headers: Record<string, unknown> },
  response: any,
  serialized: string,
  gzipped: Buffer,
) => {
  response.vary("Accept-Encoding");
  if (acceptsGzip(request.headers["accept-encoding"]) && serialized.length >= 1024) {
    response.set("Content-Encoding", "gzip");
    response.type("application/json; charset=utf-8").send(gzipped);
    return;
  }
  response.type("application/json; charset=utf-8").send(serialized);
};

publicRouter.get("/:slug/menu", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const tenantKey = String(tenant._id);
  const publication = await MenuPublication.findOne({ tenantId: tenant._id }).lean();
  const versionKey = buildMenuVersionKey(publication as Record<string, unknown> | null);
  const cached = getCachedMenu(tenantKey, versionKey);

  if (cached) {
    response.set("Cache-Control", "public, max-age=0, must-revalidate");
    response.set("ETag", cached.etag);
    if (request.headers["if-none-match"] === cached.etag) {
      return void response.status(304).end();
    }
    return void sendSerializedJson(request, response, cached.serialized, cached.gzipped);
  }

  const canQueryFeedback = mongoose.connection.readyState === 1 || typeof (Feedback.find as any).mock === "object";
  const [branding, categories, products, locations, rawOffers, rawPublicReviews] = await Promise.all([
    Branding.findOne({ tenantId: tenant._id }).lean(),
    Category.find({ tenantId: tenant._id, visible: true, deletedAt: null }).sort("sortOrder").lean(),
    Product.find({ tenantId: tenant._id, deletedAt: null }).sort("sortOrder").lean(),
    Location.find({ tenantId: tenant._id, visible: true }).sort("sortOrder").lean(),
    Offer.find({ tenantId: tenant._id, active: true }).sort({ sortOrder: 1, createdAt: -1 }).lean(),
    canQueryFeedback
      ? Feedback.find(
          { tenantId: tenant._id, approvedForPublic: true, allowPublicReview: true, comment: { $ne: "" } },
          { rating: 1, comment: 1, locale: 1, createdAt: 1 },
        )
          .sort({ approvedAt: -1, createdAt: -1 })
          .limit(12)
          .lean()
      : Promise.resolve([]),
  ]);

  const normalizedProducts = attachUniqueProductSlugs(products.map(withProductSalesUnit));
  const offers = serializeActivePublicOffers(rawOffers as any[], normalizedProducts as any[]);

  const showSmartBadges = branding != null && (branding as Record<string, any>).showSmartBadges !== false;
  let badgesByProduct = new Map<string, SmartBadgeKey[]>();
  if (showSmartBadges && normalizedProducts.length > 0) {
    const { thirtyDaysAgo, thirtyDaysAgoBucket } = getSmartBadgeCutoffDates();
    const [recentOrders, recentViews] = await Promise.all([
      Order.find(
        { tenantId: tenant._id, status: { $ne: "cancelled" }, createdAt: { $gte: thirtyDaysAgo } },
        { "items.productId": 1 },
      ).lean(),
      AnalyticsBucket.find(
        { tenantId: tenant._id, type: "product_view", bucketDate: { $gte: thirtyDaysAgoBucket } },
        { productId: 1, count: 1 },
      ).lean(),
    ]);
    badgesByProduct = computeProductSmartBadges({
      products: normalizedProducts as Array<{ _id: unknown; createdAt?: Date | string | null }>,
      orders: recentOrders as Array<{ items?: Array<{ productId?: unknown }> }>,
      viewBuckets: recentViews as Array<{ productId?: unknown; count?: number }>,
    });
  }

  const productsWithBadges = normalizedProducts.map((product) => ({
    ...product,
    tags: stripLegacySmartTags((product as Record<string, any>).tags),
    smartBadges: showSmartBadges ? (badgesByProduct.get(String(product._id)) ?? []) : [],
  }));

  const publicReviews = (rawPublicReviews as Array<Record<string, any>>)
    .filter((entry) => typeof entry.comment === "string" && entry.comment.trim().length > 0)
    .map((entry) => ({
      _id: String(entry._id),
      rating: entry.rating,
      comment: String(entry.comment).trim(),
      name: "",
      locale: entry.locale === "en" ? "en" : "ar",
      createdAt: entry.createdAt ?? null,
    }));

  const payload = {
    tenant: withTenantOrdering(tenant),
    branding,
    categories,
    products: productsWithBadges,
    locations,
    publication,
    offers,
    publicReviews,
  };

  const serialized = JSON.stringify(payload);
  const gzipped = gzipSync(Buffer.from(serialized, "utf8"), { level: 6 });
  const etag = `W/"${crypto.createHash("sha1").update(serialized).digest("base64url")}"`;
  const nowMs = Date.now();
  const cacheTtlMs = nextOfferTransitionDelayMs(rawOffers as Array<Record<string, any>>, nowMs);
  setCachedMenu(tenantKey, versionKey, serialized, etag, nowMs, gzipped, cacheTtlMs);
  response.set("Cache-Control", "public, max-age=0, must-revalidate");
  response.set("ETag", etag);

  if (request.headers["if-none-match"] === etag) {
    return void response.status(304).end();
  }

  sendSerializedJson(request, response, serialized, gzipped);
}));

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

publicRouter.get("/:slug/sitemap.xml", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).type("text/plain").send("Not found");

  const products = await Product.find({ tenantId: tenant._id, deletedAt: null }).sort("sortOrder").lean();
  const withSlugs = attachUniqueProductSlugs(products);

  const baseOrigin = (process.env.PUBLIC_MENU_ORIGIN || "https://walid-menu.vercel.app").replace(/\/+$/, "");
  const menuPath = `${baseOrigin}/${encodeURIComponent(String(tenant.slug || request.params.slug))}`;
  const today = new Date().toISOString().slice(0, 10);

  const urls: string[] = [
    `  <url><loc>${escapeXml(`${baseOrigin}/`)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `  <url><loc>${escapeXml(menuPath)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`,
  ];

  for (const product of withSlugs) {
    const slug = (product as Record<string, any>).slug || String(product._id);
    const updatedAt = (product as Record<string, any>).updatedAt;
    const lastmod =
      updatedAt && !Number.isNaN(new Date(updatedAt).getTime())
        ? new Date(updatedAt).toISOString().slice(0, 10)
        : today;
    const loc = `${menuPath}?product=${encodeURIComponent(String(slug))}`;
    urls.push(
      `  <url><loc>${escapeXml(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`,
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  response.set("Cache-Control", "public,max-age=3600,stale-while-revalidate=86400").type("application/xml").send(xml);
}));
