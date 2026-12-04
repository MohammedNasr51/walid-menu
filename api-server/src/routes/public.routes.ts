import crypto from "node:crypto";
import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.ts";
import { Branding, Category, Location, MenuPublication, Offer, Product, Tenant } from "../models.ts";
import { priceOffer, type OfferDocumentLike } from "../offer-pricing.ts";
import type { PricedProduct } from "../order-pricing.ts";
import { attachUniqueProductSlugs } from "../slug.ts";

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

  response.set("Cache-Control", "public,max-age=60,stale-while-revalidate=300").json({
    offers: serializeActivePublicOffers(rawOffers as any[], products as any[]),
  });
}));

publicRouter.get("/:slug/menu", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const [branding, categories, products, locations, publication, rawOffers] = await Promise.all([
    Branding.findOne({ tenantId: tenant._id }).lean(),
    Category.find({ tenantId: tenant._id, visible: true, deletedAt: null }).sort("sortOrder").lean(),
    Product.find({ tenantId: tenant._id, deletedAt: null }).sort("sortOrder").lean(),
    Location.find({ tenantId: tenant._id, visible: true }).sort("sortOrder").lean(),
    MenuPublication.findOne({ tenantId: tenant._id }).lean(),
    Offer.find({ tenantId: tenant._id, active: true }).sort({ sortOrder: 1, createdAt: -1 }).lean(),
  ]);

  const normalizedProducts = attachUniqueProductSlugs(products.map(withProductSalesUnit));
  const offers = serializeActivePublicOffers(rawOffers as any[], normalizedProducts as any[]);

  const payload = {
    tenant: withTenantOrdering(tenant),
    branding,
    categories,
    products: normalizedProducts,
    locations,
    publication,
    offers,
  };

  const serialized = JSON.stringify(payload);
  const etag = `W/"${crypto.createHash("sha1").update(serialized).digest("base64url")}"`;
  response.set("Cache-Control", "public,max-age=60,stale-while-revalidate=300");
  response.set("ETag", etag);

  if (request.headers["if-none-match"] === etag) {
    return void response.status(304).end();
  }

  response.type("application/json").send(serialized);
}));
