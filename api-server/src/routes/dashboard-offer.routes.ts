import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { diffAuditFields, ENTITY_AUDIT_FIELDS, pickAuditFields, recordAudit } from "../audit.ts";
import { cleanupUnusedTenantImage } from "../media-cleanup.ts";
import { bumpMenuCacheVersion } from "../menu-cache.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { Offer, Product } from "../models.ts";
import {
  normalizeOfferDiscount,
  priceOffer,
  validateOfferItemsAgainstProducts,
} from "../offer-pricing.ts";
import { OrderValidationError, type PricedProduct } from "../order-pricing.ts";
import type { AuthenticatedRequest } from "../types.ts";

const localizedInputSchema = z.object({
  ar: z.string().trim().max(300).default(""),
  en: z.string().trim().max(300).default(""),
});

const offerTitleSchema = z.object({
  ar: z.string().trim().min(1, "Arabic title is required").max(120),
  en: z.string().trim().max(120).default(""),
});

const offerChoiceSchema = z.object({
  groupIndex: z.number().int().min(0),
  choiceIndexes: z.array(z.number().int().min(0)).max(50),
});

const offerItemSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.number().finite().positive().max(1000),
  choices: z.array(offerChoiceSchema).max(30).default([]),
  note: z.string().max(500).default(""),
});

const offerDiscountSchema = z.object({
  type: z.enum(["none", "percentage", "fixed"]).default("none"),
  value: z.number().finite().min(0).default(0),
}).superRefine((val, ctx) => {
  if (val.type === "percentage" && val.value > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["value"],
      message: "Percentage discount cannot exceed 100",
    });
  }
});

const SAFE_RASTER_DATA_URL = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const safeImageSchema = z.string().trim().max(2_200_000).default("").refine(
  (value) => {
    if (!value) return true;
    if (/^\s*javascript:/i.test(value)) return false;
    if (SAFE_RASTER_DATA_URL.test(value)) return true;
    return value.length <= 500 && (value.startsWith("/") || value.startsWith("https://") || value.startsWith("http://"));
  },
  "Image must be a relative path, http(s) URL, or uploaded PNG/JPG/WebP/GIF image",
);

const nullableDateSchema = z.union([z.string().datetime(), z.null()]).optional();

const createOfferSchema = z.object({
  title: offerTitleSchema,
  description: localizedInputSchema.default({ ar: "", en: "" }),
  badge: z.object({
    ar: z.string().trim().max(60).default(""),
    en: z.string().trim().max(60).default(""),
  }).default({ ar: "", en: "" }),
  image: safeImageSchema,
  discount: offerDiscountSchema.default({ type: "none", value: 0 }),
  items: z.array(offerItemSchema).min(1).max(20),
  validFrom: nullableDateSchema,
  validTo: nullableDateSchema,
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
}).strict();

const updateOfferSchema = z.object({
  title: offerTitleSchema.optional(),
  description: localizedInputSchema.optional(),
  badge: z.object({
    ar: z.string().trim().max(60).default(""),
    en: z.string().trim().max(60).default(""),
  }).optional(),
  image: safeImageSchema.optional(),
  discount: offerDiscountSchema.optional(),
  items: z.array(offerItemSchema).min(1).max(20).optional(),
  validFrom: nullableDateSchema,
  validTo: nullableDateSchema,
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
}).strict();

const statusSchema = z.object({
  active: z.boolean(),
}).strict();

const reorderSchema = z.object({
  orderedIds: z.array(z.string().trim().min(1)).min(1).max(200),
}).strict();

async function loadTenantProductsMap(tenantId: unknown, productIds: string[]) {
  const uniqueIds = Array.from(new Set(productIds));
  if (uniqueIds.length === 0) return new Map<string, PricedProduct>();
  const products = await Product.find({
    _id: { $in: uniqueIds },
    tenantId,
    deletedAt: null,
  }).lean();
  return new Map<string, PricedProduct>(
    products.map((p) => [String(p._id), p as unknown as PricedProduct]),
  );
}

const PAST_DATE_GRACE_MS = 60_000;

function validateSchedule(
  validFrom: Date | null,
  validTo: Date | null,
  options?: {
    checkFromNotPast?: boolean;
    checkToNotPast?: boolean;
    now?: Date;
  },
) {
  const nowMs = (options?.now ?? new Date()).getTime();
  const cutoffMs = nowMs - PAST_DATE_GRACE_MS;

  if (options?.checkFromNotPast && validFrom && validFrom.getTime() < cutoffMs) {
    throw new OrderValidationError("Offer 'validFrom' cannot be in the past");
  }
  if (options?.checkToNotPast && validTo && validTo.getTime() < cutoffMs) {
    throw new OrderValidationError("Offer 'validTo' cannot be in the past");
  }
  if (validFrom && validTo && validFrom.getTime() > validTo.getTime()) {
    throw new OrderValidationError("Offer 'validFrom' must be on or before 'validTo'");
  }
}

export const dashboardOfferRouter = Router();
dashboardOfferRouter.use("/offers", requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;

dashboardOfferRouter.get("/offers", requirePermission("offers", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const tenantId = getUser(request).tenantId;
  const offers = await Offer.find({ tenantId }).sort({ sortOrder: 1, createdAt: -1 }).lean();

  const productIds = offers.flatMap((offer: any) =>
    (Array.isArray(offer.items) ? offer.items : []).map((item: any) => String(item.productId)),
  );
  const productsById = await loadTenantProductsMap(tenantId, productIds);
  const now = new Date();

  response.json({
    offers: offers.map((offer: any) => priceOffer(offer, productsById, now)),
  });
}));

dashboardOfferRouter.post("/offers", requirePermission("offers", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const parsed = createOfferSchema.parse(request.body);
  const user = getUser(request);

  if (parsed.items.some((item) => !mongoose.Types.ObjectId.isValid(item.productId))) {
    return void response.status(400).json({ message: "Invalid product ID in offer items" });
  }

  const validFrom = parsed.validFrom ? new Date(parsed.validFrom) : null;
  const validTo = parsed.validTo ? new Date(parsed.validTo) : null;
  const productsById = await loadTenantProductsMap(
    user.tenantId,
    parsed.items.map((item) => item.productId),
  );

  try {
    validateSchedule(validFrom, validTo, { checkFromNotPast: true, checkToNotPast: true });
    validateOfferItemsAgainstProducts(parsed.items, productsById);
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return void response.status(error.status).json({ message: error.message });
    }
    throw error;
  }

  const discount = normalizeOfferDiscount(parsed.discount);
  const created = await Offer.create({
    tenantId: user.tenantId,
    title: parsed.title,
    description: parsed.description,
    badge: parsed.badge,
    image: parsed.image,
    discount,
    items: parsed.items.map((item) => ({
      productId: new mongoose.Types.ObjectId(item.productId),
      quantity: item.quantity,
      choices: item.choices,
      note: item.note.trim(),
    })),
    validFrom,
    validTo,
    active: parsed.active,
    sortOrder: parsed.sortOrder,
  });

  const plain = typeof (created as any).toObject === "function" ? (created as any).toObject() : created;
  await recordAudit({
    user,
    action: "create",
    entity: "offer",
    entityId: created._id,
    summary: `Created offer: ${parsed.title.ar || parsed.title.en}`,
    before: null,
    after: pickAuditFields(plain, ENTITY_AUDIT_FIELDS.offer),
  });

  await bumpMenuCacheVersion(user.tenantId);
  response.status(201).json({ offer: priceOffer(plain, productsById) });
}));

dashboardOfferRouter.patch("/offers/reorder", requirePermission("offers", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const parsed = reorderSchema.parse(request.body);
  const user = getUser(request);

  const uniqueIds = Array.from(new Set(parsed.orderedIds));
  if (uniqueIds.length !== parsed.orderedIds.length) {
    return void response.status(400).json({ message: "Duplicate offer IDs in reorder list" });
  }
  if (uniqueIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return void response.status(400).json({ message: "Invalid offer ID in reorder list" });
  }

  const existing = await Offer.find({ _id: { $in: uniqueIds }, tenantId: user.tenantId }).lean();
  if (existing.length !== uniqueIds.length) {
    return void response.status(404).json({ message: "One or more offers were not found" });
  }

  await Promise.all(
    uniqueIds.map((id, index) =>
      Offer.findOneAndUpdate(
        { _id: id, tenantId: user.tenantId },
        { $set: { sortOrder: index } },
        { new: true },
      ),
    ),
  );

  await recordAudit({
    user,
    action: "update",
    entity: "offer",
    summary: `Reordered ${uniqueIds.length} offers`,
    before: null,
    after: { orderedCount: uniqueIds.length },
  });

  const offers = await Offer.find({ tenantId: user.tenantId }).sort({ sortOrder: 1, createdAt: -1 }).lean();
  const productIds = offers.flatMap((offer: any) =>
    (Array.isArray(offer.items) ? offer.items : []).map((item: any) => String(item.productId)),
  );
  const productsById = await loadTenantProductsMap(user.tenantId, productIds);

  await bumpMenuCacheVersion(user.tenantId);
  response.json({
    offers: offers.map((offer: any) => priceOffer(offer, productsById)),
  });
}));

dashboardOfferRouter.patch("/offers/:id/status", requirePermission("offers", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const offerId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(offerId)) {
    return void response.status(400).json({ message: "Invalid offer ID" });
  }

  const parsed = statusSchema.parse(request.body);
  const user = getUser(request);

  const beforeDoc = await Offer.findOne({ _id: offerId, tenantId: user.tenantId }).lean();
  if (!beforeDoc) {
    return void response.status(404).json({ message: "Offer not found" });
  }

  const updated = await Offer.findOneAndUpdate(
    { _id: offerId, tenantId: user.tenantId },
    { $set: { active: parsed.active } },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) {
    return void response.status(404).json({ message: "Offer not found" });
  }

  await recordAudit({
    user,
    action: parsed.active ? "enable" : "disable",
    entity: "offer",
    entityId: updated._id,
    summary: `${parsed.active ? "Enabled" : "Disabled"} offer: ${(updated as any).title?.ar || offerId}`,
    before: { active: (beforeDoc as any).active !== false },
    after: { active: parsed.active },
  });

  const productIds = (Array.isArray((updated as any).items) ? (updated as any).items : []).map((i: any) =>
    String(i.productId),
  );
  const productsById = await loadTenantProductsMap(user.tenantId, productIds);
  await bumpMenuCacheVersion(user.tenantId);
  response.json({ offer: priceOffer(updated as any, productsById) });
}));

dashboardOfferRouter.patch("/offers/:id", requirePermission("offers", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const offerId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(offerId)) {
    return void response.status(400).json({ message: "Invalid offer ID" });
  }

  const parsed = updateOfferSchema.parse(request.body);
  const user = getUser(request);

  const beforeDoc = await Offer.findOne({ _id: offerId, tenantId: user.tenantId }).lean();
  if (!beforeDoc) {
    return void response.status(404).json({ message: "Offer not found" });
  }

  const nextValidFrom =
    parsed.validFrom !== undefined
      ? (parsed.validFrom ? new Date(parsed.validFrom) : null)
      : ((beforeDoc as any).validFrom ? new Date((beforeDoc as any).validFrom) : null);
  const nextValidTo =
    parsed.validTo !== undefined
      ? (parsed.validTo ? new Date(parsed.validTo) : null)
      : ((beforeDoc as any).validTo ? new Date((beforeDoc as any).validTo) : null);

  const nextItems = parsed.items ?? (Array.isArray((beforeDoc as any).items)
    ? (beforeDoc as any).items.map((item: any) => ({
        productId: String(item.productId),
        quantity: item.quantity,
        choices: item.choices ?? [],
        note: item.note ?? "",
      }))
    : []);

  if (nextItems.some((item: any) => !mongoose.Types.ObjectId.isValid(item.productId))) {
    return void response.status(400).json({ message: "Invalid product ID in offer items" });
  }

  const productsById = await loadTenantProductsMap(
    user.tenantId,
    nextItems.map((item: any) => item.productId),
  );

  const prevValidFromMs = (beforeDoc as any).validFrom ? new Date((beforeDoc as any).validFrom).getTime() : null;
  const prevValidToMs = (beforeDoc as any).validTo ? new Date((beforeDoc as any).validTo).getTime() : null;
  const validFromChanged =
    parsed.validFrom !== undefined &&
    (nextValidFrom ? nextValidFrom.getTime() : null) !== prevValidFromMs;
  const validToChanged =
    parsed.validTo !== undefined &&
    (nextValidTo ? nextValidTo.getTime() : null) !== prevValidToMs;

  try {
    validateSchedule(nextValidFrom, nextValidTo, {
      checkFromNotPast: validFromChanged,
      checkToNotPast: validToChanged,
    });
    if (parsed.items !== undefined) {
      validateOfferItemsAgainstProducts(parsed.items, productsById);
    }
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return void response.status(error.status).json({ message: error.message });
    }
    throw error;
  }

  const updateFields: Record<string, unknown> = {};
  if (parsed.title !== undefined) updateFields.title = parsed.title;
  if (parsed.description !== undefined) updateFields.description = parsed.description;
  if (parsed.badge !== undefined) updateFields.badge = parsed.badge;
  if (parsed.image !== undefined) updateFields.image = parsed.image;
  if (parsed.discount !== undefined) updateFields.discount = normalizeOfferDiscount(parsed.discount);
  if (parsed.items !== undefined) {
    updateFields.items = parsed.items.map((item) => ({
      productId: new mongoose.Types.ObjectId(item.productId),
      quantity: item.quantity,
      choices: item.choices,
      note: item.note.trim(),
    }));
  }
  if (parsed.validFrom !== undefined) updateFields.validFrom = nextValidFrom;
  if (parsed.validTo !== undefined) updateFields.validTo = nextValidTo;
  if (parsed.active !== undefined) updateFields.active = parsed.active;
  if (parsed.sortOrder !== undefined) updateFields.sortOrder = parsed.sortOrder;

  const updated = await Offer.findOneAndUpdate(
    { _id: offerId, tenantId: user.tenantId },
    { $set: updateFields },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) {
    return void response.status(404).json({ message: "Offer not found" });
  }

  const previousOfferImage = (beforeDoc as any)?.image;
  const nextOfferImage = (updated as any)?.image;
  if (previousOfferImage && previousOfferImage !== nextOfferImage) {
    await cleanupUnusedTenantImage({
      tenantId: user.tenantId,
      imageUrl: previousOfferImage,
      excludeOfferId: updated._id,
    });
  }

  const diff = diffAuditFields(beforeDoc as any, updated as any, ENTITY_AUDIT_FIELDS.offer);
  await recordAudit({
    user,
    action: "update",
    entity: "offer",
    entityId: updated._id,
    summary: `Updated offer: ${(updated as any).title?.ar || offerId}`,
    before: diff.before,
    after: diff.after,
  });

  await bumpMenuCacheVersion(user.tenantId);
  response.json({ offer: priceOffer(updated as any, productsById) });
}));

dashboardOfferRouter.delete("/offers/:id", requirePermission("offers", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const offerId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(offerId)) {
    return void response.status(400).json({ message: "Invalid offer ID" });
  }

  const user = getUser(request);
  const deleted = await Offer.findOneAndDelete({ _id: offerId, tenantId: user.tenantId }).lean();
  if (!deleted) {
    return void response.status(404).json({ message: "Offer not found" });
  }

  if ((deleted as any)?.image) {
    await cleanupUnusedTenantImage({
      tenantId: user.tenantId,
      imageUrl: (deleted as any).image,
      excludeOfferId: deleted._id,
    });
  }

  await recordAudit({
    user,
    action: "delete",
    entity: "offer",
    entityId: deleted._id,
    summary: `Deleted offer: ${(deleted as any).title?.ar || offerId}`,
    before: pickAuditFields(deleted as any, ENTITY_AUDIT_FIELDS.offer),
    after: null,
  });

  await bumpMenuCacheVersion(user.tenantId);
  response.status(204).end();
}));
