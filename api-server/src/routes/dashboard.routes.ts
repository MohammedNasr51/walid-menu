import { Router } from "express";
import QRCode from "qrcode";
import type { Model } from "mongoose";
import {
  diffAuditFields,
  ENTITY_AUDIT_FIELDS,
  pickAuditFields,
  recordAudit,
  type AuditEntity,
} from "../audit.ts";
import { env } from "../config.ts";
import { cleanupUnusedTenantImage } from "../media-cleanup.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requirePasswordReady } from "../middleware/auth.ts";
import { Branding, Category, Location, MenuPublication, Product } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;
const clean = (value: unknown) => typeof value === "string" ? value.replace(/[<>]/g, "").trim() : value;
const normalizeProductPricing = (data: Record<string, any>) => {
  const discount = data.discount;
  const oldPrice = Number(data.oldPrice);
  if (!discount || discount.type === "none" || !Number.isFinite(oldPrice) || oldPrice <= 0) {
    return { ...data, discount: discount?.type === "none" ? { type: "none", value: 0 } : discount };
  }

  const type = discount.type === "fixed" ? "fixed" : "percentage";
  const maximum = type === "percentage" ? 100 : oldPrice;
  const value = Math.max(0, Math.min(Number(discount.value) || 0, maximum));
  const basePrice = type === "percentage" ? oldPrice * (1 - value / 100) : oldPrice - value;
  return { ...data, oldPrice, basePrice: Number(basePrice.toFixed(2)), discount: { type, value } };
};

const labelForDoc = (doc: Record<string, any> | null | undefined, fallback: string) =>
  doc?.name?.ar || doc?.name?.en || doc?.label?.ar || doc?.label?.en || doc?.businessName?.ar || fallback;

dashboardRouter.get("/overview", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const tenantId = getUser(request).tenantId;
  const [categories, products, unavailable, discounts, publication] = await Promise.all([
    Category.countDocuments({ tenantId, deletedAt: null }),
    Product.countDocuments({ tenantId, deletedAt: null }),
    Product.countDocuments({ tenantId, available: false, deletedAt: null }),
    Product.countDocuments({ tenantId, "discount.value": { $gt: 0 }, deletedAt: null }),
    MenuPublication.findOne({ tenantId }).lean(),
  ]);
  response.json({ categories, products, unavailable, discounts, publication });
}));

dashboardRouter.get("/branding", asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await Branding.findOne({ tenantId: getUser(request).tenantId }));
}));

dashboardRouter.patch("/branding", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const data = Object.fromEntries(Object.entries(request.body).map(([key, value]) => [key, clean(value)]));
  const user = getUser(request);
  const beforeDoc = await Branding.findOne({ tenantId: user.tenantId }).lean();
  const branding = await Branding.findOneAndUpdate(
    { tenantId: user.tenantId }, { $set: data }, { new: true, runValidators: true },
  );
  const afterDoc = branding && typeof (branding as any).toObject === "function" ? (branding as any).toObject() : branding;
  const previousLogo = (beforeDoc as any)?.logo;
  const nextLogo = (afterDoc as any)?.logo;
  if (previousLogo && previousLogo !== nextLogo) {
    await cleanupUnusedTenantImage({ tenantId: user.tenantId, imageUrl: previousLogo });
  }
  const diff = diffAuditFields(beforeDoc as any, afterDoc as any, ENTITY_AUDIT_FIELDS.branding);
  await recordAudit({
    user,
    action: "update",
    entity: "branding",
    entityId: branding?._id,
    summary: `Updated branding (${labelForDoc(afterDoc as any, "branding")})`,
    before: diff.before,
    after: diff.after,
  });
  response.json(branding);
}));

type ResourceConfig = {
  model: Model<any>;
  entity: AuditEntity;
  fields: readonly string[];
  softDelete: Record<string, unknown>;
};

const resources: Record<string, ResourceConfig> = {
  categories: {
    model: Category,
    entity: "category",
    fields: ENTITY_AUDIT_FIELDS.category,
    softDelete: { deletedAt: () => new Date() },
  },
  products: {
    model: Product,
    entity: "product",
    fields: ENTITY_AUDIT_FIELDS.product,
    softDelete: { deletedAt: () => new Date() },
  },
  locations: {
    model: Location,
    entity: "location",
    fields: ENTITY_AUDIT_FIELDS.location,
    softDelete: { visible: false },
  },
};

for (const [path, config] of Object.entries(resources)) {
  dashboardRouter.get(`/${path}`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const includeDeleted = (path === "products" || path === "categories") && request.query.deleted === "true";
    response.json(await config.model.find({
      tenantId: getUser(request).tenantId,
      ...(!includeDeleted && (path === "products" || path === "categories") ? { deletedAt: null } : {}),
    }).sort("sortOrder"));
  }));

  dashboardRouter.post(`/${path}`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const user = getUser(request);
    const body = path === "products" ? normalizeProductPricing(request.body) : request.body;
    const document = await config.model.create({ ...body, tenantId: user.tenantId });
    const plain = typeof document.toObject === "function" ? document.toObject() : document;
    await recordAudit({
      user,
      action: "create",
      entity: config.entity,
      entityId: document._id,
      summary: `Created ${config.entity}: ${labelForDoc(plain, String(document._id))}`,
      before: null,
      after: pickAuditFields(plain, config.fields),
    });
    response.status(201).json(document);
  }));

  dashboardRouter.patch(`/${path}/:id`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const user = getUser(request);
    const { _id: _ignoredId, tenantId: _ignoredTenant, deletedAt: _ignoredDeletion, ...rawUpdate } = request.body;
    const update = path === "products" ? normalizeProductPricing(rawUpdate) : rawUpdate;
    const beforeDoc = await config.model.findOne({ _id: request.params.id, tenantId: user.tenantId }).lean();
    if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

    const document = await config.model.findOneAndUpdate(
      { _id: request.params.id, tenantId: user.tenantId },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!document) return void response.status(404).json({ message: "Not found" });

    const afterDoc = typeof document.toObject === "function" ? document.toObject() : document;
    if (path === "products") {
      const previousImage = (beforeDoc as any)?.image;
      const nextImage = (afterDoc as any)?.image;
      if (previousImage && previousImage !== nextImage) {
        await cleanupUnusedTenantImage({
          tenantId: user.tenantId,
          imageUrl: previousImage,
          excludeProductId: document._id,
        });
      }
    }
    const diff = diffAuditFields(beforeDoc as any, afterDoc, config.fields);
    await recordAudit({
      user,
      action: "update",
      entity: config.entity,
      entityId: document._id,
      summary: `Updated ${config.entity}: ${labelForDoc(afterDoc, String(document._id))}`,
      before: diff.before,
      after: diff.after,
    });
    response.json(document);
  }));

  dashboardRouter.delete(`/${path}/:id`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const user = getUser(request);
    const beforeDoc = await config.model.findOne({ _id: request.params.id, tenantId: user.tenantId }).lean();
    if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

    const update = Object.fromEntries(
      Object.entries(config.softDelete).map(([key, value]) => [key, typeof value === "function" ? value() : value]),
    );
    const document = await config.model.findOneAndUpdate(
      { _id: request.params.id, tenantId: user.tenantId }, { $set: update }, { new: true },
    );
    if (!document) return void response.status(404).json({ message: "Not found" });

    const afterDoc = typeof document.toObject === "function" ? document.toObject() : document;
    if (path === "products" && (beforeDoc as any)?.image) {
      const deletedFromR2 = await cleanupUnusedTenantImage({
        tenantId: user.tenantId,
        imageUrl: (beforeDoc as any).image,
        excludeProductId: document._id,
      });
      if (deletedFromR2) {
        await Product.findOneAndUpdate(
          { _id: document._id, tenantId: user.tenantId },
          { $set: { image: "" } },
        );
      }
    }
    const diff = diffAuditFields(beforeDoc as any, afterDoc, config.fields);
    await recordAudit({
      user,
      action: "delete",
      entity: config.entity,
      entityId: document._id,
      summary: `Deleted ${config.entity}: ${labelForDoc(beforeDoc as any, String(document._id))}`,
      before: diff.before ?? pickAuditFields(beforeDoc as any, config.fields),
      after: diff.after,
    });
    response.json(document);
  }));
}

dashboardRouter.post("/products/:id/restore", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const user = getUser(request);
  const beforeDoc = await Product.findOne({ _id: request.params.id, tenantId: user.tenantId }).lean();
  if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

  const restored = await Product.findOneAndUpdate(
    { _id: request.params.id, tenantId: user.tenantId }, { $unset: { deletedAt: 1 } }, { new: true },
  );
  if (!restored) return void response.status(404).json({ message: "Not found" });

  const afterDoc = typeof restored.toObject === "function" ? restored.toObject() : restored;
  await recordAudit({
    user,
    action: "restore",
    entity: "product",
    entityId: restored._id,
    summary: `Restored product: ${labelForDoc(afterDoc as any, String(restored._id))}`,
    before: { deletedAt: (beforeDoc as any).deletedAt ?? null },
    after: { deletedAt: null },
  });
  response.json(restored);
}));

dashboardRouter.post("/products/:id/duplicate", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const user = getUser(request);
  const source = await Product.findOne({ _id: request.params.id, tenantId: user.tenantId }).lean();
  if (!source) return void response.status(404).json({ message: "Not found" });
  const { _id, ...copy } = source;
  const sourceName = copy.name ?? { ar: "", en: "" };
  copy.name = { ar: `${sourceName.ar} - نسخة`, en: `${sourceName.en} - Copy` };
  const created = await Product.create(copy);
  const plain = typeof created.toObject === "function" ? created.toObject() : created;
  await recordAudit({
    user,
    action: "create",
    entity: "product",
    entityId: created._id,
    summary: `Duplicated product: ${labelForDoc(plain as any, String(created._id))}`,
    before: null,
    after: pickAuditFields(plain as any, ENTITY_AUDIT_FIELDS.product),
    metadata: { duplicatedFrom: String(source._id) },
  });
  response.status(201).json(created);
}));

dashboardRouter.get("/publication", asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await MenuPublication.findOne({ tenantId: getUser(request).tenantId }));
}));

dashboardRouter.post("/publication/publish", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const user = getUser(request);
  const beforeDoc = await MenuPublication.findOne({ tenantId: user.tenantId }).lean();
  const publication = await MenuPublication.findOneAndUpdate(
    { tenantId: user.tenantId },
    { $set: { status: "published", publishedAt: new Date() }, $inc: { version: 1 } },
    { new: true, upsert: true },
  );
  await recordAudit({
    user,
    action: "publish",
    entity: "publication",
    entityId: publication?._id,
    summary: `Published menu version ${publication?.version ?? 1}`,
    before: beforeDoc ? { status: (beforeDoc as any).status, version: (beforeDoc as any).version } : null,
    after: publication ? { status: (publication as any).status, version: (publication as any).version } : null,
  });
  response.json(publication);
}));

dashboardRouter.get("/qr", asyncHandler(async (_request, response) => {
  response.json({
    url: env.publicMenuUrl,
    svg: await QRCode.toString(env.publicMenuUrl, { type: "svg", color: { dark: "#103f3e", light: "#ffffff" } }),
    png: await QRCode.toDataURL(env.publicMenuUrl, { width: 640 }),
  });
}));
