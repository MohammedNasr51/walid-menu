import { Router } from "express";
import QRCode from "qrcode";
import type { Model } from "mongoose";
import { env } from "../config.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth } from "../middleware/auth.ts";
import { AuditLog, Branding, Category, Location, MenuPublication, Product } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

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
  const branding = await Branding.findOneAndUpdate(
    { tenantId: user.tenantId }, { $set: data }, { new: true, runValidators: true },
  );
  await AuditLog.create({ tenantId: user.tenantId, userId: user._id, action: "update", entity: "Branding", entityId: branding?._id });
  response.json(branding);
}));

type ResourceConfig = { model: Model<any>; entity: string; softDelete: Record<string, unknown> };
const resources: Record<string, ResourceConfig> = {
  categories: { model: Category, entity: "categories", softDelete: { deletedAt: () => new Date() } },
  products: { model: Product, entity: "products", softDelete: { deletedAt: () => new Date() } },
  locations: { model: Location, entity: "locations", softDelete: { visible: false } },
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
    await AuditLog.create({ tenantId: user.tenantId, userId: user._id, action: "create", entity: config.entity, entityId: document._id });
    response.status(201).json(document);
  }));

  dashboardRouter.patch(`/${path}/:id`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const { _id: _ignoredId, tenantId: _ignoredTenant, deletedAt: _ignoredDeletion, ...rawUpdate } = request.body;
    const update = path === "products" ? normalizeProductPricing(rawUpdate) : rawUpdate;
    const document = await config.model.findOneAndUpdate(
      { _id: request.params.id, tenantId: getUser(request).tenantId },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!document) return void response.status(404).json({ message: "Not found" });
    response.json(document);
  }));

  dashboardRouter.delete(`/${path}/:id`, asyncHandler(async (request: AuthenticatedRequest, response) => {
    const update = Object.fromEntries(Object.entries(config.softDelete).map(([key, value]) => [key, typeof value === "function" ? value() : value]));
    const document = await config.model.findOneAndUpdate(
      { _id: request.params.id, tenantId: getUser(request).tenantId }, { $set: update }, { new: true },
    );
    if (!document) return void response.status(404).json({ message: "Not found" });
    response.json(document);
  }));
}

dashboardRouter.post("/products/:id/restore", asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await Product.findOneAndUpdate(
    { _id: request.params.id, tenantId: getUser(request).tenantId }, { $unset: { deletedAt: 1 } }, { new: true },
  ));
}));

dashboardRouter.post("/products/:id/duplicate", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const source = await Product.findOne({ _id: request.params.id, tenantId: getUser(request).tenantId }).lean();
  if (!source) return void response.status(404).json({ message: "Not found" });
  const { _id, ...copy } = source;
  const sourceName = copy.name ?? { ar: "", en: "" };
  copy.name = { ar: `${sourceName.ar} - نسخة`, en: `${sourceName.en} - Copy` };
  response.status(201).json(await Product.create(copy));
}));

dashboardRouter.get("/publication", asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await MenuPublication.findOne({ tenantId: getUser(request).tenantId }));
}));

dashboardRouter.post("/publication/publish", asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await MenuPublication.findOneAndUpdate(
    { tenantId: getUser(request).tenantId },
    { $set: { status: "published", publishedAt: new Date() }, $inc: { version: 1 } },
    { new: true, upsert: true },
  ));
}));

dashboardRouter.get("/qr", asyncHandler(async (_request, response) => {
  response.json({
    url: env.publicMenuUrl,
    svg: await QRCode.toString(env.publicMenuUrl, { type: "svg", color: { dark: "#103f3e", light: "#ffffff" } }),
    png: await QRCode.toDataURL(env.publicMenuUrl, { width: 640 }),
  });
}));
