import { Router } from "express";
import mongoose from "mongoose";
import QRCode from "qrcode";
import type { Model } from "mongoose";
import { z } from "zod";
import {
  diffAuditFields,
  ENTITY_AUDIT_FIELDS,
  pickAuditFields,
  recordAudit,
  type AuditEntity,
} from "../audit.ts";
import { env } from "../config.ts";
import { buildDefaultBranding } from "../branding-defaults.ts";
import {
  conflictResponseBody,
  expectedUpdatedAtSchema,
  isStaleUpdate,
  parseExpectedUpdatedAt,
} from "../concurrency.ts";
import { cleanupUnusedTenantImage } from "../media-cleanup.ts";
import { bumpMenuCacheVersion, invalidateMenuCache } from "../menu-cache.ts";
import { slugifyProductName } from "../slug.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAnyPermission, requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { AuditLog, Branding, Category, Feedback, Location, MenuPublication, Order, Product, Tenant } from "../models.ts";
import { hasSectionPermission, type SectionKey } from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;
const stripAngles = (value: string) => value.replace(/[<>]/g, "").trim();

const SAFE_RASTER_DATA_URL = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i;
const safeMediaUrlSchema = z.string().trim().max(1_200_000).refine(
  (value) => {
    if (!value) return true;
    if (/^\s*(?:javascript|vbscript|data:text|data:image\/svg)/i.test(value)) return false;
    if (SAFE_RASTER_DATA_URL.test(value)) return true;
    return value.length <= 2048 && (value.startsWith("/") || /^https?:\/\//i.test(value));
  },
  "Invalid image URL",
);

const safeHttpUrlSchema = z.string().trim().max(1000).refine(
  (value) => !value || /^https?:\/\//i.test(value),
  "URL must start with http:// or https://",
);

const localizedSchema = (maxLen = 300) =>
  z.object({
    ar: z.string().max(maxLen).transform(stripAngles).default(""),
    en: z.string().max(maxLen).transform(stripAngles).default(""),
  });

const colorSchema = z.string().trim().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Invalid color hex");

const heroUpdateSchema = z.object({
  eyebrow: localizedSchema(120).optional(),
  title: localizedSchema(180).optional(),
  description: localizedSchema(320).optional(),
  logo: safeMediaUrlSchema.optional(),
}).strict();

const footerUpdateSchema = z.object({
  tagline: localizedSchema(220).optional(),
  note: localizedSchema(220).optional(),
  showLogo: z.boolean().optional(),
  showShareButton: z.boolean().optional(),
}).strict();

const objectIdStringSchema = z.string().trim().refine((val) => mongoose.Types.ObjectId.isValid(val), "Invalid ID");

const landingUpdateSchema = z.object({
  showOffers: z.boolean().optional(),
  showCategories: z.boolean().optional(),
  showPicks: z.boolean().optional(),
  showLocations: z.boolean().optional(),
  showReviews: z.boolean().optional(),
  picksEyebrow: localizedSchema(120).optional(),
  picksTitle: localizedSchema(160).optional(),
  pickProductIds: z.array(objectIdStringSchema).max(24).optional(),
  pickCategoryIds: z.array(objectIdStringSchema).max(6).optional(),
}).strict();

const brandingUpdateSchema = z.object({
  businessName: localizedSchema(160).optional(),
  slogan: localizedSchema(300).optional(),
  logo: safeMediaUrlSchema.optional(),
  coverImage: safeMediaUrlSchema.optional(),
  primaryColor: colorSchema.optional(),
  secondaryColor: colorSchema.optional(),
  backgroundColor: colorSchema.optional(),
  arabicFont: z.string().trim().max(80).transform(stripAngles).optional(),
  englishFont: z.string().trim().max(80).transform(stripAngles).optional(),
  cardStyle: z.enum(["soft", "rounded", "minimal"]).optional(),
  layout: z.enum(["grid", "list"]).optional(),
  showProductImages: z.boolean().optional(),
  showSmartBadges: z.boolean().optional(),
  hero: heroUpdateSchema.optional(),
  footer: footerUpdateSchema.optional(),
  landing: landingUpdateSchema.optional(),
  expectedUpdatedAt: expectedUpdatedAtSchema,
});

const optionChoiceSchema = z.object({
  name: localizedSchema(120),
  priceDelta: z.number().finite().min(0).max(1_000_000).default(0),
});

const optionGroupSchema = z.object({
  name: localizedSchema(120),
  type: z.enum(["single", "multi"]).default("single"),
  required: z.boolean().default(false),
  choices: z.array(optionChoiceSchema).max(50).default([]),
});

const discountSchema = z.object({
  type: z.enum(["percentage", "fixed", "none"]).default("none"),
  value: z.number().finite().min(0).max(1_000_000).default(0),
});

const categoryCreateSchema = z.object({
  parentId: objectIdStringSchema.nullable().optional(),
  name: localizedSchema(160),
  description: localizedSchema(500).default({ ar: "", en: "" }),
  image: safeMediaUrlSchema.optional(),
  sortOrder: z.number().finite().min(0).max(100_000).default(1),
  visible: z.boolean().default(true),
});

const categoryUpdateSchema = categoryCreateSchema.partial().extend({
  expectedUpdatedAt: expectedUpdatedAtSchema,
});

const productCreateSchema = z.object({
  categoryId: objectIdStringSchema,
  name: localizedSchema(160),
  description: localizedSchema(1000).default({ ar: "", en: "" }),
  image: safeMediaUrlSchema.default(""),
  salesUnit: z.enum(["piece", "kg"]).default("piece"),
  basePrice: z.number().finite().min(0).max(1_000_000),
  oldPrice: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  discount: discountSchema.optional(),
  available: z.boolean().default(true),
  featured: z.boolean().default(false),
  tags: z.array(localizedSchema(60)).max(20).optional(),
  variantGroups: z.array(optionGroupSchema).max(20).optional(),
  extraGroups: z.array(optionGroupSchema).max(20).optional(),
  sortOrder: z.number().finite().min(0).max(100_000).default(1),
});

const productUpdateSchema = productCreateSchema.partial().extend({
  expectedUpdatedAt: expectedUpdatedAtSchema,
});

const locationCreateSchema = z.object({
  label: localizedSchema(160),
  address: localizedSchema(400).default({ ar: "", en: "" }),
  phone: z.string().trim().max(40).transform(stripAngles).default(""),
  mapUrl: safeHttpUrlSchema.optional(),
  openingHours: localizedSchema(200).optional(),
  sortOrder: z.number().finite().min(0).max(100_000).default(1),
  visible: z.boolean().default(true),
});

const locationUpdateSchema = locationCreateSchema.partial().extend({
  expectedUpdatedAt: expectedUpdatedAtSchema,
});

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

const FEEDBACK_RATING_AR: Record<string, string> = {
  better: "تقييم إيجابي",
  same: "تقييم جيد",
  worse: "ملاحظة تحتاج تحسين",
};

const AUDIT_ENTITY_AR: Record<string, string> = {
  branding: "هوية المتجر",
  category: "قسم",
  product: "منتج",
  location: "فرع",
  offer: "عرض",
  order: "طلب",
  ordering_settings: "إعدادات الطلب والتواصل",
  staff: "موظف",
  role: "دور وصلاحيات",
  feedback: "رأي عميل",
  publication: "نشر المنيو",
};

const AUDIT_ACTION_AR: Record<string, string> = {
  create: "أضاف",
  update: "عدّل",
  delete: "حذف",
  restore: "استعاد",
  duplicate: "كرّر",
  disable: "عطّل",
  enable: "فعّل",
  status_change: "غيّر حالة",
  publish: "نشر",
  password_reset: "أعاد تعيين كلمة مرور",
  password_change: "غيّر كلمة مرور",
  role_change: "عدّل صلاحيات",
};

dashboardRouter.get("/notifications", asyncHandler(async (request: AuthenticatedRequest, response) => {
  const user = getUser(request);
  const tenantId = user.tenantId;
  const canViewOrders = hasSectionPermission(user, "orders", "view");
  const canViewFeedback = hasSectionPermission(user, "feedback", "view");
  const canViewAudit = hasSectionPermission(user, "audit_logs", "view");

  const [pendingOrdersCount, recentOrders, totalFeedbackCount, recentFeedback, recentAudit] = await Promise.all([
    canViewOrders ? Order.countDocuments({ tenantId, status: "whatsapp_opened" }) : Promise.resolve(0),
    canViewOrders
      ? Order.find({ tenantId })
          .sort({ createdAt: -1 })
          .limit(8)
          .select("_id reference total customer.name status createdAt")
          .lean()
      : Promise.resolve([]),
    canViewFeedback ? Feedback.countDocuments({ tenantId }) : Promise.resolve(0),
    canViewFeedback
      ? Feedback.find({ tenantId })
          .sort({ createdAt: -1 })
          .limit(8)
          .select("_id rating comment contactName createdAt")
          .lean()
      : Promise.resolve([]),
    canViewAudit
      ? AuditLog.find({
          tenantId,
          userId: { $ne: user._id },
          ...(user.email ? { actorEmail: { $ne: user.email } } : {}),
          ...(user.role !== "owner" ? { actorRole: { $ne: "owner" } } : {}),
        })
          .sort({ createdAt: -1 })
          .limit(8)
          .select("_id action entity summary actorName actorRole actorRoleName createdAt")
          .lean()
      : Promise.resolve([]),
  ]);

  const events: Array<{
    id: string;
    type: "order" | "feedback" | "audit";
    title: string;
    body: string;
    targetPage: "orders" | "feedback" | "audit-logs";
    entityId?: string;
    createdAt: string;
  }> = [];

  for (const order of recentOrders as Array<Record<string, any>>) {
    if (!order.createdAt) continue;
    const customerName = typeof order.customer?.name === "string" && order.customer.name.trim()
      ? order.customer.name.trim()
      : "عميل";
    const total = Number(order.total || 0).toFixed(2);
    events.push({
      id: `order:${String(order._id)}`,
      type: "order",
      title: `طلب جديد #${order.reference || ""}`.trim(),
      body: `${customerName} · ${total} ج.م`,
      targetPage: "orders",
      entityId: String(order._id),
      createdAt: new Date(order.createdAt).toISOString(),
    });
  }

  for (const fb of recentFeedback as Array<Record<string, any>>) {
    if (!fb.createdAt) continue;
    const ratingText = FEEDBACK_RATING_AR[String(fb.rating || "")] || "تقييم جديد";
    const commentSnippet = typeof fb.comment === "string" && fb.comment.trim()
      ? fb.comment.trim().slice(0, 72)
      : fb.contactName
        ? `من ${String(fb.contactName).trim()}`
        : "بدون تعليق مكتوب";
    events.push({
      id: `feedback:${String(fb._id)}`,
      type: "feedback",
      title: `رأي عميل · ${ratingText}`,
      body: commentSnippet,
      targetPage: "feedback",
      entityId: String(fb._id),
      createdAt: new Date(fb.createdAt).toISOString(),
    });
  }

  for (const log of recentAudit as Array<Record<string, any>>) {
    if (!log.createdAt) continue;
    const actor = typeof log.actorName === "string" && log.actorName.trim() ? log.actorName.trim() : "أحد أعضاء الفريق";
    const actionLabel = AUDIT_ACTION_AR[String(log.action || "")] || "حدّث";
    const entityLabel = AUDIT_ENTITY_AR[String(log.entity || "")] || "بيانات";
    const body = typeof log.summary === "string" && log.summary.trim()
      ? log.summary.trim().slice(0, 80)
      : `${actionLabel} ${entityLabel}`;
    events.push({
      id: `audit:${String(log._id)}`,
      type: "audit",
      title: `${actor} ${actionLabel} ${entityLabel}`,
      body,
      targetPage: "audit-logs",
      entityId: String(log._id),
      createdAt: new Date(log.createdAt).toISOString(),
    });
  }

  events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const latestOrder = (recentOrders as Array<Record<string, any>>)[0];
  const latestFeedback = (recentFeedback as Array<Record<string, any>>)[0];
  const latestAudit = (recentAudit as Array<Record<string, any>>)[0];

  response.json({
    pendingOrdersCount,
    latestOrderAt: latestOrder?.createdAt ? new Date(latestOrder.createdAt).toISOString() : null,
    totalFeedbackCount,
    latestFeedbackAt: latestFeedback?.createdAt ? new Date(latestFeedback.createdAt).toISOString() : null,
    latestAuditAt: latestAudit?.createdAt ? new Date(latestAudit.createdAt).toISOString() : null,
    events: events.slice(0, 15),
  });
}));

dashboardRouter.get("/overview", requirePermission("overview", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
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

dashboardRouter.get("/branding", requirePermission("branding", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await Branding.findOne({ tenantId: getUser(request).tenantId }));
}));

dashboardRouter.get("/branding/defaults", requirePermission("branding", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const tenant = await Tenant.findById(getUser(request).tenantId).lean() as Record<string, any> | null;
  response.json(buildDefaultBranding(tenant?.name));
}));

dashboardRouter.patch("/branding", requirePermission("branding", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const { expectedUpdatedAt, ...data } = brandingUpdateSchema.parse(request.body);
  const user = getUser(request);
  const beforeDoc = await Branding.findOne({ tenantId: user.tenantId }).lean();
  if (isStaleUpdate((beforeDoc as any)?.updatedAt, expectedUpdatedAt)) {
    return void response.status(409).json(conflictResponseBody(beforeDoc));
  }
  const expectedDate = parseExpectedUpdatedAt(expectedUpdatedAt);
  const brandingFilter: Record<string, unknown> = { tenantId: user.tenantId };
  if (expectedDate && (beforeDoc as any)?.updatedAt) {
    brandingFilter.updatedAt = expectedDate;
  }
  const branding = await Branding.findOneAndUpdate(
    brandingFilter, { $set: data }, { new: true, runValidators: true },
  );
  if (!branding && expectedDate) {
    const latest = await Branding.findOne({ tenantId: user.tenantId }).lean();
    return void response.status(409).json(conflictResponseBody(latest));
  }
  const afterDoc = branding && typeof (branding as any).toObject === "function" ? (branding as any).toObject() : branding;
  const previousLogo = (beforeDoc as any)?.logo;
  const nextLogo = (afterDoc as any)?.logo;
  if (previousLogo && previousLogo !== nextLogo) {
    await cleanupUnusedTenantImage({ tenantId: user.tenantId, imageUrl: previousLogo });
  }
  const previousHeroLogo = (beforeDoc as any)?.hero?.logo;
  const nextHeroLogo = (afterDoc as any)?.hero?.logo;
  if (previousHeroLogo && previousHeroLogo !== nextHeroLogo) {
    await cleanupUnusedTenantImage({ tenantId: user.tenantId, imageUrl: previousHeroLogo });
  }
  const previousCoverImage = (beforeDoc as any)?.coverImage;
  const nextCoverImage = (afterDoc as any)?.coverImage;
  if (previousCoverImage && previousCoverImage !== nextCoverImage) {
    await cleanupUnusedTenantImage({ tenantId: user.tenantId, imageUrl: previousCoverImage });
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
  await bumpMenuCacheVersion(user.tenantId);
  response.json(branding);
}));

type ResourceConfig = {
  model: Model<any>;
  entity: AuditEntity;
  section: SectionKey;
  readChecks: Array<[SectionKey, "view" | "edit"]>;
  fields: readonly string[];
  softDelete: Record<string, unknown>;
  createSchema: z.ZodTypeAny;
  updateSchema: z.ZodTypeAny;
};

const resources: Record<string, ResourceConfig> = {
  categories: {
    model: Category,
    entity: "category",
    section: "categories",
    readChecks: [["categories", "view"], ["products", "view"], ["offers", "view"], ["branding", "view"]],
    fields: ENTITY_AUDIT_FIELDS.category,
    softDelete: { deletedAt: () => new Date() },
    createSchema: categoryCreateSchema,
    updateSchema: categoryUpdateSchema,
  },
  products: {
    model: Product,
    entity: "product",
    section: "products",
    readChecks: [["products", "view"], ["offers", "view"]],
    fields: ENTITY_AUDIT_FIELDS.product,
    softDelete: { deletedAt: () => new Date() },
    createSchema: productCreateSchema,
    updateSchema: productUpdateSchema,
  },
  locations: {
    model: Location,
    entity: "location",
    section: "locations",
    readChecks: [["locations", "view"]],
    fields: ENTITY_AUDIT_FIELDS.location,
    softDelete: { visible: false },
    createSchema: locationCreateSchema,
    updateSchema: locationUpdateSchema,
  },
};

const escapeRegex = (raw: string) => raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

for (const [path, config] of Object.entries(resources)) {
  dashboardRouter.get(`/${path}`, requireAnyPermission(config.readChecks), asyncHandler(async (request: AuthenticatedRequest, response) => {
    const includeDeleted = (path === "products" || path === "categories") && request.query.deleted === "true";
    const baseFilter: Record<string, unknown> = {
      tenantId: getUser(request).tenantId,
      ...(!includeDeleted && (path === "products" || path === "categories") ? { deletedAt: null } : {}),
    };

    if (request.query.page === undefined) {
      response.json(await config.model.find(baseFilter).sort("sortOrder"));
      return;
    }

    const page = Math.max(1, Number.parseInt(String(request.query.page), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(request.query.limit ?? "25"), 10) || 25));
    const filter: Record<string, unknown> = { ...baseFilter };

    const searchRaw = typeof request.query.search === "string" ? request.query.search.trim() : "";
    if (searchRaw) {
      const rx = new RegExp(escapeRegex(searchRaw), "i");
      filter.$or = path === "locations"
        ? [{ "label.ar": rx }, { "label.en": rx }, { "address.ar": rx }, { "address.en": rx }, { phone: rx }]
        : [{ "name.ar": rx }, { "name.en": rx }, { "description.ar": rx }, { "description.en": rx }];
    }

    if (path === "products" && typeof request.query.categoryId === "string" && request.query.categoryId !== "all" && mongoose.Types.ObjectId.isValid(request.query.categoryId)) {
      filter.categoryId = request.query.categoryId;
    }

    if (request.query.status === "active") {
      filter[path === "products" ? "available" : "visible"] = true;
    } else if (request.query.status === "inactive") {
      filter[path === "products" ? "available" : "visible"] = false;
    }

    if (path === "products") {
      if (request.query.salesUnit === "piece" || request.query.salesUnit === "kg") {
        filter.salesUnit = request.query.salesUnit;
      }
      if (request.query.featuredOnly === "true") {
        filter.featured = true;
      }
      if (request.query.discountedOnly === "true") {
        filter["discount.value"] = { $gt: 0 };
      }
    }

    const sortBy = typeof request.query.sortBy === "string" ? request.query.sortBy : "order-asc";
    const nameField = path === "locations" ? "label.ar" : "name.ar";
    const sortMap: Record<string, Record<string, 1 | -1>> = {
      "order-asc": { sortOrder: 1, createdAt: 1 },
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      "name-asc": { [nameField]: 1 },
      "name-desc": { [nameField]: -1 },
      "price-asc": { basePrice: 1, sortOrder: 1 },
      "price-desc": { basePrice: -1, sortOrder: 1 },
    };
    const sortSpec = sortMap[sortBy] ?? sortMap["order-asc"];

    const [items, total] = await Promise.all([
      config.model.find(filter).sort(sortSpec).skip((page - 1) * limit).limit(limit).lean(),
      config.model.countDocuments(filter),
    ]);

    response.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  }));

  dashboardRouter.post(`/${path}`, requirePermission(config.section, "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
    const user = getUser(request);
    const validated = config.createSchema.parse(request.body) as Record<string, any>;
    const body = path === "products"
      ? { ...normalizeProductPricing(validated), slug: slugifyProductName(validated.name) }
      : validated;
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
    await bumpMenuCacheVersion(user.tenantId, {
      catalogChanged: config.entity === "category" || config.entity === "product",
    });
    response.status(201).json(document);
  }));

  dashboardRouter.patch(`/${path}/:id`, requirePermission(config.section, "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
    const resourceId = String(request.params.id ?? "");
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      return void response.status(400).json({ message: "Invalid resource ID" });
    }
    const user = getUser(request);
    const { expectedUpdatedAt, ...validated } = config.updateSchema.parse(request.body) as Record<string, any>;
    const update = path === "products"
      ? {
          ...normalizeProductPricing(validated),
          ...(validated.name ? { slug: slugifyProductName(validated.name) } : {}),
        }
      : validated;
    const beforeDoc = await config.model.findOne({ _id: resourceId, tenantId: user.tenantId }).lean();
    if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

    if (isStaleUpdate((beforeDoc as any)?.updatedAt, expectedUpdatedAt)) {
      return void response.status(409).json(conflictResponseBody(beforeDoc));
    }

    const expectedDate = parseExpectedUpdatedAt(expectedUpdatedAt);
    const updateFilter: Record<string, unknown> = { _id: resourceId, tenantId: user.tenantId };
    if (expectedDate && (beforeDoc as any)?.updatedAt) {
      updateFilter.updatedAt = expectedDate;
    }

    const document = await config.model.findOneAndUpdate(
      updateFilter,
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!document) {
      if (expectedDate) {
        const latest = await config.model.findOne({ _id: resourceId, tenantId: user.tenantId }).lean();
        if (latest) {
          return void response.status(409).json(conflictResponseBody(latest));
        }
      }
      return void response.status(404).json({ message: "Not found" });
    }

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
    await bumpMenuCacheVersion(user.tenantId, {
      catalogChanged: config.entity === "category" || config.entity === "product",
    });
    response.json(document);
  }));

  dashboardRouter.delete(`/${path}/:id`, requirePermission(config.section, "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
    const resourceId = String(request.params.id ?? "");
    if (!mongoose.Types.ObjectId.isValid(resourceId)) {
      return void response.status(400).json({ message: "Invalid resource ID" });
    }
    const user = getUser(request);
    const beforeDoc = await config.model.findOne({ _id: resourceId, tenantId: user.tenantId }).lean();
    if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

    const update = Object.fromEntries(
      Object.entries(config.softDelete).map(([key, value]) => [key, typeof value === "function" ? value() : value]),
    );
    const document = await config.model.findOneAndUpdate(
      { _id: resourceId, tenantId: user.tenantId }, { $set: update }, { new: true },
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
    await bumpMenuCacheVersion(user.tenantId, {
      catalogChanged: config.entity === "category" || config.entity === "product",
    });
    response.json(document);
  }));
}

dashboardRouter.post("/products/:id/restore", requirePermission("products", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const resourceId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(resourceId)) {
    return void response.status(400).json({ message: "Invalid product ID" });
  }
  const user = getUser(request);
  const beforeDoc = await Product.findOne({ _id: resourceId, tenantId: user.tenantId }).lean();
  if (!beforeDoc) return void response.status(404).json({ message: "Not found" });

  const restored = await Product.findOneAndUpdate(
    { _id: resourceId, tenantId: user.tenantId }, { $unset: { deletedAt: 1 } }, { new: true },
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
  await bumpMenuCacheVersion(user.tenantId, { catalogChanged: true });
  response.json(restored);
}));

dashboardRouter.post("/products/:id/duplicate", requirePermission("products", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const resourceId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(resourceId)) {
    return void response.status(400).json({ message: "Invalid product ID" });
  }
  const user = getUser(request);
  const source = await Product.findOne({ _id: resourceId, tenantId: user.tenantId }).lean();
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
  await bumpMenuCacheVersion(user.tenantId, { catalogChanged: true });
  response.status(201).json(created);
}));

dashboardRouter.get("/publication", requirePermission("overview", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  response.json(await MenuPublication.findOne({ tenantId: getUser(request).tenantId }));
}));

dashboardRouter.post("/publication/publish", requirePermission("overview", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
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
  invalidateMenuCache(user.tenantId);
  response.json(publication);
}));

async function fetchLogoAsDataUrl(url: string): Promise<string> {
  if (!/^https:\/\//i.test(url)) return "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return "";
      const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!contentType.startsWith("image/")) return "";
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.byteLength === 0 || buffer.byteLength > 2 * 1024 * 1024) return "";
      return `data:${contentType};base64,${buffer.toString("base64")}`;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return "";
  }
}

dashboardRouter.get("/qr", requirePermission("qr", "view"), asyncHandler(async (request, response) => {
  const target = request.query.target === "menu" ? "menu" : "home";
  const homeUrl = env.publicMenuUrl.replace(/\/+$/, "");
  const menuUrl = homeUrl.endsWith("/menu") ? homeUrl : `${homeUrl}/menu`;
  const url = target === "menu" ? menuUrl : homeUrl;
  const user = getUser(request);
  const branding = await Branding.findOne({ tenantId: user.tenantId }).lean();
  const rawColor = typeof branding?.primaryColor === "string" ? branding.primaryColor.trim() : "";
  const brandColor = /^#[0-9a-f]{6}$/i.test(rawColor) ? rawColor : "#186462";
  const logoUrl = typeof branding?.logo === "string" && branding.logo.trim() ? branding.logo.trim() : "/logo.png";
  const [svg, png, logoDataUrl] = await Promise.all([
    QRCode.toString(url, {
      type: "svg",
      errorCorrectionLevel: "H",
      margin: 2,
      color: { dark: brandColor, light: "#ffffff" },
    }),
    QRCode.toDataURL(url, {
      width: 1024,
      errorCorrectionLevel: "H",
      margin: 2,
      color: { dark: brandColor, light: "#ffffff" },
    }),
    fetchLogoAsDataUrl(logoUrl),
  ]);
  response.json({
    url,
    homeUrl,
    menuUrl,
    target,
    brandColor,
    logoUrl,
    logoDataUrl,
    svg,
    png,
  });
}));

const bulkImportVariantGroupSchema = z.object({
  name: z.object({
    ar: z.string().trim().min(1).max(80).transform(stripAngles),
    en: z.string().trim().max(80).optional().default("").transform(stripAngles),
  }),
  type: z.enum(["single", "multi"]).default("single"),
  required: z.boolean().default(true),
  choices: z.array(
    z.object({
      name: z.object({
        ar: z.string().trim().min(1).max(80).transform(stripAngles),
        en: z.string().trim().max(80).optional().default("").transform(stripAngles),
      }),
      priceDelta: z.number().finite().min(0).max(100000),
    }),
  ).min(1).max(20),
});

const bulkImportItemSchema = z.object({
  name: z.object({
    ar: z.string().trim().min(1).max(140).transform(stripAngles),
    en: z.string().trim().max(140).optional().default("").transform(stripAngles),
  }),
  description: z.object({
    ar: z.string().trim().max(500).optional().default("").transform(stripAngles),
    en: z.string().trim().max(500).optional().default("").transform(stripAngles),
  }).optional().default({ ar: "", en: "" }),
  basePrice: z.number().finite().min(0).max(100000),
  salesUnit: z.enum(["piece", "kg"]).optional().default("piece"),
  variantGroups: z.array(bulkImportVariantGroupSchema).max(5).optional().default([]),
});

const bulkImportCategorySchema = z.object({
  name: z.object({
    ar: z.string().trim().min(1).max(120).transform(stripAngles),
    en: z.string().trim().max(120).optional().default("").transform(stripAngles),
  }),
  description: z.object({
    ar: z.string().trim().max(400).optional().default("").transform(stripAngles),
    en: z.string().trim().max(400).optional().default("").transform(stripAngles),
  }).optional().default({ ar: "", en: "" }),
  items: z.array(bulkImportItemSchema).min(1).max(300),
});

const bulkImportSchema = z.object({
  mode: z.enum(["append", "upsert"]).optional().default("append"),
  categories: z.array(bulkImportCategorySchema).min(1).max(60),
});

dashboardRouter.post("/menu-import", requirePermission("products", "edit"), asyncHandler(async (request, response) => {
  const user = getUser(request);
  const parsed = bulkImportSchema.safeParse(request.body);
  if (!parsed.success) {
    return void response.status(400).json({ message: "Invalid menu import payload" });
  }

  const totalIncomingItems = parsed.data.categories.reduce((sum, cat) => sum + cat.items.length, 0);
  if (totalIncomingItems > 500) {
    return void response.status(400).json({ message: "Maximum 500 items per import" });
  }

  const [existingCategories, existingProducts] = await Promise.all([
    Category.find({ tenantId: user.tenantId, deletedAt: null }).lean(),
    Product.find({ tenantId: user.tenantId, deletedAt: null }).lean(),
  ]);

  const categoryByNormName = new Map<string, { _id: mongoose.Types.ObjectId; image?: string }>();
  let maxCategorySort = -1;
  for (const cat of existingCategories) {
    const arKey = String(cat.name?.ar ?? "").trim().toLowerCase();
    if (arKey) categoryByNormName.set(arKey, { _id: cat._id as mongoose.Types.ObjectId, image: cat.image ?? "" });
    if (typeof cat.sortOrder === "number" && cat.sortOrder > maxCategorySort) {
      maxCategorySort = cat.sortOrder;
    }
  }

  const productByCatAndName = new Map<string, Record<string, any>>();
  const maxProductSortByCat = new Map<string, number>();
  const usedSlugs = new Set<string>();
  for (const prod of existingProducts) {
    const catKey = String(prod.categoryId);
    const arKey = String(prod.name?.ar ?? "").trim().toLowerCase();
    if (arKey) productByCatAndName.set(`${catKey}:${arKey}`, prod);
    const sortVal = typeof prod.sortOrder === "number" ? prod.sortOrder : -1;
    if (sortVal > (maxProductSortByCat.get(catKey) ?? -1)) {
      maxProductSortByCat.set(catKey, sortVal);
    }
    if (typeof prod.slug === "string" && prod.slug.trim()) {
      usedSlugs.add(prod.slug.trim());
    }
  }

  const allocateUniqueSlug = (name: { ar: string; en?: string }, id: mongoose.Types.ObjectId): string => {
    const base = slugifyProductName(name) || String(id);
    if (!usedSlugs.has(base)) {
      usedSlugs.add(base);
      return base;
    }
    let counter = 2;
    while (usedSlugs.has(`${base}-${counter}`)) counter += 1;
    const candidate = `${base}-${counter}`;
    usedSlugs.add(candidate);
    return candidate;
  };

  let categoriesCreated = 0;
  let productsUpdated = 0;
  let productsSkipped = 0;
  const productsToInsert: Array<Record<string, unknown>> = [];
  const bulkUpdates: Array<{ updateOne: { filter: Record<string, unknown>; update: Record<string, unknown> } }> = [];

  for (const incomingCat of parsed.data.categories) {
    const normCatName = incomingCat.name.ar.trim().toLowerCase();
    let catEntry = categoryByNormName.get(normCatName);

    if (!catEntry) {
      maxCategorySort += 1;
      const createdCat = await Category.create({
        tenantId: user.tenantId,
        name: incomingCat.name,
        description: incomingCat.description,
        image: "",
        sortOrder: maxCategorySort,
        visible: true,
      });
      catEntry = { _id: createdCat._id as mongoose.Types.ObjectId, image: "" };
      categoryByNormName.set(normCatName, catEntry);
      categoriesCreated += 1;
    }

    const catIdStr = String(catEntry._id);
    let nextSort = (maxProductSortByCat.get(catIdStr) ?? -1) + 1;

    for (const item of incomingCat.items) {
      const normItemName = item.name.ar.trim().toLowerCase();
      const lookupKey = `${catIdStr}:${normItemName}`;
      const existingProd = productByCatAndName.get(lookupKey);

      if (existingProd) {
        if (parsed.data.mode === "upsert") {
          const updateFields: Record<string, unknown> = { basePrice: item.basePrice };
          if (item.description.ar || item.description.en) {
            updateFields.description = {
              ar: item.description.ar || existingProd.description?.ar || "",
              en: item.description.en || existingProd.description?.en || "",
            };
          }
          if (item.name.en && !existingProd.name?.en) {
            updateFields["name.en"] = item.name.en;
          }
          if (item.variantGroups.length > 0) {
            updateFields.variantGroups = item.variantGroups;
          }
          bulkUpdates.push({
            updateOne: {
              filter: { _id: existingProd._id, tenantId: user.tenantId },
              update: { $set: updateFields },
            },
          });
          productsUpdated += 1;
        } else {
          productsSkipped += 1;
        }
        continue;
      }

      const newId = new mongoose.Types.ObjectId();
      const slug = allocateUniqueSlug(item.name, newId);
      const doc = {
        _id: newId,
        tenantId: user.tenantId,
        categoryId: catEntry._id,
        slug,
        name: item.name,
        description: item.description,
        image: catEntry.image || "",
        salesUnit: item.salesUnit,
        basePrice: item.basePrice,
        discount: { type: "none", value: 0 },
        available: true,
        featured: false,
        tags: [],
        variantGroups: item.variantGroups,
        extraGroups: [],
        sortOrder: nextSort,
      };
      nextSort += 1;
      productsToInsert.push(doc);
      productByCatAndName.set(lookupKey, doc);
    }
    maxProductSortByCat.set(catIdStr, nextSort - 1);
  }

  const dbOps: Array<Promise<unknown>> = [];
  if (productsToInsert.length > 0) {
    dbOps.push(Product.insertMany(productsToInsert));
  }
  if (bulkUpdates.length > 0) {
    dbOps.push(Product.bulkWrite(bulkUpdates as any));
  }
  await Promise.all(dbOps);

  await recordAudit({
    user,
    action: "create",
    entity: "product",
    summary: `Bulk menu import (${parsed.data.mode}): +${categoriesCreated} categories, +${productsToInsert.length} products, ~${productsUpdated} updated, ${productsSkipped} skipped`,
    after: {
      mode: parsed.data.mode,
      categoriesCreated,
      productsCreated: productsToInsert.length,
      productsUpdated,
      productsSkipped,
    },
  });

  invalidateMenuCache(user.tenantId);
  await bumpMenuCacheVersion(user.tenantId, { catalogChanged: true });

  response.status(201).json({
    categoriesCreated,
    productsCreated: productsToInsert.length,
    productsUpdated,
    productsSkipped,
  });
}));
