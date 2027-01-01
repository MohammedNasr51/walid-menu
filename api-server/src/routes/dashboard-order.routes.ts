import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { recordAudit } from "../audit.ts";
import {
  conflictResponseBody,
  expectedUpdatedAtSchema,
  isStaleUpdate,
  parseExpectedUpdatedAt,
  toIsoTimestamp,
} from "../concurrency.ts";
import { bumpMenuCacheVersion } from "../menu-cache.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAnyPermission, requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { Order, Tenant } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";
import {
  normalizeDeliverySettings,
  normalizeWorkingHours,
  validateDeliverySettingsInput,
  validateWorkingHoursInput,
} from "../working-hours.ts";

export const WHATSAPP_NUMBER_REGEX = /^[1-9][0-9]{7,14}$/;

export function normalizeWhatsappNumber(raw: string): string | null {
  const stripped = raw.replace(/\s+/g, "").replace(/^\+/, "");
  return WHATSAPP_NUMBER_REGEX.test(stripped) ? stripped : null;
}

export type TenantSocialLinks = {
  facebook: string;
  instagram: string;
  tiktok: string;
  whatsapp: string;
};

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeSocialUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > 300) return null;
  return isValidHttpUrl(trimmed) ? trimmed : null;
}

export function normalizeSocialWhatsapp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > 300) return null;
  if (isValidHttpUrl(trimmed)) return trimmed;
  const digits = normalizeWhatsappNumber(trimmed);
  return digits ? `https://wa.me/${digits}` : null;
}

const serializeSocialLinks = (links?: Record<string, unknown>): TenantSocialLinks => ({
  facebook: typeof links?.facebook === "string" ? links.facebook : "",
  instagram: typeof links?.instagram === "string" ? links.instagram : "",
  tiktok: typeof links?.tiktok === "string" ? links.tiktok : "",
  whatsapp: typeof links?.whatsapp === "string" ? links.whatsapp : "",
});

const socialLinksSchema = z.object({
  facebook: z.string().max(300).optional(),
  instagram: z.string().max(300).optional(),
  tiktok: z.string().max(300).optional(),
  whatsapp: z.string().max(300).optional(),
}).strict();

const localizedMessageSchema = (maxLen: number) =>
  z.object({
    ar: z.string().max(maxLen).optional(),
    en: z.string().max(maxLen).optional(),
  }).strict();

const workingHoursSchema = z.object({
  enabled: z.boolean().optional(),
  timezone: z.string().max(64).optional(),
  openTime: z.string().max(10).optional(),
  closeTime: z.string().max(10).optional(),
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  bannerTitle: localizedMessageSchema(140).optional(),
  bannerMessage: localizedMessageSchema(320).optional(),
  cartMessage: localizedMessageSchema(320).optional(),
}).strict();

const deliverySettingsSchema = z.object({
  feeMode: z.enum(["by_area", "fixed", "free"]).optional(),
  fixedFee: z.number().finite().min(0).max(10_000).optional(),
  note: localizedMessageSchema(200).optional(),
}).strict();

const orderingSettingsSchema = z.object({
  orderingWhatsapp: z.string().optional(),
  socialLinks: socialLinksSchema.optional(),
  workingHours: workingHoursSchema.optional(),
  deliverySettings: deliverySettingsSchema.optional(),
  expectedUpdatedAt: expectedUpdatedAtSchema,
}).strict().refine(
  (value) =>
    value.orderingWhatsapp !== undefined ||
    value.socialLinks !== undefined ||
    value.workingHours !== undefined ||
    value.deliverySettings !== undefined,
  { message: "Provide orderingWhatsapp, socialLinks, workingHours, or deliverySettings to update" },
);

export const dashboardOrderRouter = Router();
dashboardOrderRouter.use(requireAuth, requirePasswordReady);

const getUser = (request: AuthenticatedRequest) => request.user!;

dashboardOrderRouter.get("/ordering-settings", requirePermission("ordering_settings", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const tenant = await Tenant.findById(getUser(request).tenantId).lean();
  if (!tenant) return void response.status(404).json({ message: "Tenant not found" });
  const updatedAt = toIsoTimestamp((tenant as any).updatedAt);
  response.json({
    orderingWhatsapp: typeof tenant.orderingWhatsapp === "string" ? tenant.orderingWhatsapp : "",
    socialLinks: serializeSocialLinks(tenant.socialLinks as Record<string, unknown> | undefined),
    workingHours: normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
    deliverySettings: normalizeDeliverySettings(tenant.deliverySettings as Record<string, unknown> | undefined),
    ...(updatedAt ? { updatedAt } : {}),
  });
}));

dashboardOrderRouter.patch("/ordering-settings", requirePermission("ordering_settings", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const user = getUser(request);
  const parsed = orderingSettingsSchema.parse(request.body);

  const previousTenant = await Tenant.findById(user.tenantId).lean();
  if (isStaleUpdate((previousTenant as any)?.updatedAt, parsed.expectedUpdatedAt)) {
    return void response.status(409).json(conflictResponseBody());
  }
  const previousWhatsapp = typeof previousTenant?.orderingWhatsapp === "string" ? previousTenant.orderingWhatsapp : "";
  const previousSocial = serializeSocialLinks(previousTenant?.socialLinks as Record<string, unknown> | undefined);
  const previousWorkingHours = normalizeWorkingHours(previousTenant?.workingHours as Record<string, unknown> | undefined);
  const previousDeliverySettings = normalizeDeliverySettings(previousTenant?.deliverySettings as Record<string, unknown> | undefined);

  const setUpdate: Record<string, unknown> = {};
  const beforeAudit: Record<string, unknown> = {};
  const afterAudit: Record<string, unknown> = {};

  if (parsed.orderingWhatsapp !== undefined) {
    const normalized = normalizeWhatsappNumber(parsed.orderingWhatsapp);
    if (!normalized) {
      return void response.status(400).json({
        message: "Invalid WhatsApp number. Enter 8 to 15 digits in international format without a leading zero.",
      });
    }
    setUpdate.orderingWhatsapp = normalized;
    beforeAudit.orderingWhatsapp = previousWhatsapp;
    afterAudit.orderingWhatsapp = normalized;
  }

  if (parsed.socialLinks !== undefined) {
    const nextSocial: TenantSocialLinks = { ...previousSocial };

    for (const key of ["facebook", "instagram", "tiktok"] as const) {
      if (parsed.socialLinks[key] !== undefined) {
        const normalizedUrl = normalizeSocialUrl(parsed.socialLinks[key]!);
        if (normalizedUrl === null) {
          return void response.status(400).json({
            message: `Invalid ${key} URL. Use a valid https:// or http:// link, or leave it empty.`,
          });
        }
        nextSocial[key] = normalizedUrl;
      }
    }

    if (parsed.socialLinks.whatsapp !== undefined) {
      const normalizedWa = normalizeSocialWhatsapp(parsed.socialLinks.whatsapp);
      if (normalizedWa === null) {
        return void response.status(400).json({
          message: "Invalid social WhatsApp link. Use a valid https://wa.me/... link or international digits.",
        });
      }
      nextSocial.whatsapp = normalizedWa;
    }

    setUpdate.socialLinks = nextSocial;
    beforeAudit.socialLinks = previousSocial;
    afterAudit.socialLinks = nextSocial;
  }

  if (parsed.workingHours !== undefined) {
    const validated = validateWorkingHoursInput(parsed.workingHours as Record<string, unknown>, previousWorkingHours);
    if (!validated.ok) {
      return void response.status(400).json({ message: validated.message });
    }
    setUpdate.workingHours = validated.value;
    beforeAudit.workingHours = previousWorkingHours;
    afterAudit.workingHours = validated.value;
  }

  if (parsed.deliverySettings !== undefined) {
    const validated = validateDeliverySettingsInput(parsed.deliverySettings as Record<string, unknown>, previousDeliverySettings);
    if (!validated.ok) {
      return void response.status(400).json({ message: validated.message });
    }
    setUpdate.deliverySettings = validated.value;
    beforeAudit.deliverySettings = previousDeliverySettings;
    afterAudit.deliverySettings = validated.value;
  }

  const expectedDate = parseExpectedUpdatedAt(parsed.expectedUpdatedAt);
  const tenantFilter: Record<string, unknown> = { _id: user.tenantId };
  if (expectedDate && (previousTenant as any)?.updatedAt) {
    tenantFilter.updatedAt = expectedDate;
  }

  const tenant = await Tenant.findOneAndUpdate(
    tenantFilter,
    { $set: setUpdate },
    { new: true, runValidators: true },
  ).lean();

  if (!tenant) {
    if (expectedDate) {
      const latest = await Tenant.findById(user.tenantId).lean();
      if (latest) return void response.status(409).json(conflictResponseBody());
    }
    return void response.status(404).json({ message: "Tenant not found" });
  }

  const updatedSections: string[] = [];
  if (parsed.orderingWhatsapp !== undefined) updatedSections.push("WhatsApp ordering number");
  if (parsed.socialLinks !== undefined) updatedSections.push("social media links");
  if (parsed.workingHours !== undefined) updatedSections.push("working hours");
  if (parsed.deliverySettings !== undefined) updatedSections.push("delivery settings");

  await recordAudit({
    user,
    action: "update",
    entity: "ordering_settings",
    entityId: tenant._id,
    summary: `Updated ${updatedSections.join(" and ")}`,
    before: beforeAudit,
    after: afterAudit,
  });

  await bumpMenuCacheVersion(user.tenantId);
  const updatedAt = toIsoTimestamp((tenant as any).updatedAt);
  response.json({
    orderingWhatsapp: typeof tenant.orderingWhatsapp === "string" ? tenant.orderingWhatsapp : "",
    socialLinks: serializeSocialLinks(tenant.socialLinks as Record<string, unknown> | undefined),
    workingHours: normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
    deliverySettings: normalizeDeliverySettings(tenant.deliverySettings as Record<string, unknown> | undefined),
    ...(updatedAt ? { updatedAt } : {}),
  });
}));

const workingHoursUpdateBodySchema = z.object({
  workingHours: workingHoursSchema.optional(),
  deliverySettings: deliverySettingsSchema.optional(),
  expectedUpdatedAt: expectedUpdatedAtSchema,
}).strict().refine(
  (value) => value.workingHours !== undefined || value.deliverySettings !== undefined,
  { message: "Provide workingHours or deliverySettings to update" },
);

dashboardOrderRouter.get(
  "/working-hours",
  requireAnyPermission([["locations", "view"], ["ordering_settings", "view"]]),
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const tenant = await Tenant.findById(getUser(request).tenantId).lean();
    if (!tenant) return void response.status(404).json({ message: "Tenant not found" });
    const updatedAt = toIsoTimestamp((tenant as any).updatedAt);
    response.json({
      workingHours: normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
      deliverySettings: normalizeDeliverySettings(tenant.deliverySettings as Record<string, unknown> | undefined),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }),
);

dashboardOrderRouter.patch(
  "/working-hours",
  requireAnyPermission([["locations", "edit"], ["ordering_settings", "edit"]]),
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const user = getUser(request);
    const parsed = workingHoursUpdateBodySchema.parse(request.body);
    const previousTenant = await Tenant.findById(user.tenantId).lean();
    if (isStaleUpdate((previousTenant as any)?.updatedAt, parsed.expectedUpdatedAt)) {
      return void response.status(409).json(conflictResponseBody());
    }
    const previousWorkingHours = normalizeWorkingHours(previousTenant?.workingHours as Record<string, unknown> | undefined);
    const previousDeliverySettings = normalizeDeliverySettings(previousTenant?.deliverySettings as Record<string, unknown> | undefined);

    const setUpdate: Record<string, unknown> = {};
    const beforeAudit: Record<string, unknown> = {};
    const afterAudit: Record<string, unknown> = {};

    if (parsed.workingHours !== undefined) {
      const validated = validateWorkingHoursInput(parsed.workingHours as Record<string, unknown>, previousWorkingHours);
      if (!validated.ok) {
        return void response.status(400).json({ message: validated.message });
      }
      setUpdate.workingHours = validated.value;
      beforeAudit.workingHours = previousWorkingHours;
      afterAudit.workingHours = validated.value;
    }

    if (parsed.deliverySettings !== undefined) {
      const validated = validateDeliverySettingsInput(parsed.deliverySettings as Record<string, unknown>, previousDeliverySettings);
      if (!validated.ok) {
        return void response.status(400).json({ message: validated.message });
      }
      setUpdate.deliverySettings = validated.value;
      beforeAudit.deliverySettings = previousDeliverySettings;
      afterAudit.deliverySettings = validated.value;
    }

    const expectedDate = parseExpectedUpdatedAt(parsed.expectedUpdatedAt);
    const whFilter: Record<string, unknown> = { _id: user.tenantId };
    if (expectedDate && (previousTenant as any)?.updatedAt) {
      whFilter.updatedAt = expectedDate;
    }

    const tenant = await Tenant.findOneAndUpdate(
      whFilter,
      { $set: setUpdate },
      { new: true, runValidators: true },
    ).lean();

    if (!tenant) {
      if (expectedDate) {
        const latest = await Tenant.findById(user.tenantId).lean();
        if (latest) return void response.status(409).json(conflictResponseBody());
      }
      return void response.status(404).json({ message: "Tenant not found" });
    }

    await recordAudit({
      user,
      action: "update",
      entity: "ordering_settings",
      entityId: tenant._id,
      summary: parsed.deliverySettings && !parsed.workingHours ? "Updated delivery settings" : "Updated working hours",
      before: beforeAudit,
      after: afterAudit,
    });

    await bumpMenuCacheVersion(user.tenantId);
    const updatedAt = toIsoTimestamp((tenant as any).updatedAt);
    response.json({
      workingHours: normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
      deliverySettings: normalizeDeliverySettings(tenant.deliverySettings as Record<string, unknown> | undefined),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }),
);

const updateOrderStatusSchema = z.object({
  status: z.enum(["confirmed", "cancelled"]),
  expectedUpdatedAt: expectedUpdatedAtSchema,
}).strict();

const serializeDashboardOrder = (order: Record<string, any>) => {
  const updatedAt = toIsoTimestamp(order.updatedAt);
  const rawCustomer = order.customer && typeof order.customer === "object" ? order.customer : null;
  const customer = rawCustomer
    ? {
        orderType: rawCustomer.orderType === "pickup" ? "pickup" : "delivery",
        name: typeof rawCustomer.name === "string" ? rawCustomer.name.trim() : "",
        phone: typeof rawCustomer.phone === "string" ? rawCustomer.phone.trim() : "",
        address: typeof rawCustomer.address === "string" ? rawCustomer.address.trim() : "",
      }
    : undefined;
  return {
    _id: order._id,
    reference: order.reference,
    createdAt: order.createdAt,
    ...(updatedAt ? { updatedAt } : {}),
    status: order.status,
    total: order.total,
    ...(typeof order.deliveryFee === "number" && order.deliveryFee > 0 ? { deliveryFee: order.deliveryFee } : {}),
    ...(typeof order.orderNote === "string" && order.orderNote.trim() ? { orderNote: order.orderNote.trim() } : {}),
    ...(customer ? { customer } : {}),
    items: order.items,
  };
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const listOrdersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(200),
  skip: z.coerce.number().int().min(0).max(50_000).default(0),
  from: z.string().regex(DATE_REGEX, "Invalid 'from' date; expected YYYY-MM-DD").optional(),
  to: z.string().regex(DATE_REGEX, "Invalid 'to' date; expected YYYY-MM-DD").optional(),
});

dashboardOrderRouter.get("/orders", requirePermission("orders", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const { limit, skip, from, to } = listOrdersQuerySchema.parse(request.query);
  const filter: Record<string, unknown> = { tenantId: getUser(request).tenantId };
  if (from || to) {
    const fromDate = from ? new Date(`${from}T00:00:00.000Z`) : null;
    const toDate = to ? new Date(`${to}T23:59:59.999Z`) : null;
    if ((fromDate && Number.isNaN(fromDate.getTime())) || (toDate && Number.isNaN(toDate.getTime()))) {
      return void response.status(400).json({ message: "Invalid calendar date in range" });
    }
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      return void response.status(400).json({ message: "'from' date must be on or before 'to' date" });
    }
    const createdAt: Record<string, Date> = {};
    if (fromDate) createdAt.$gte = fromDate;
    if (toDate) createdAt.$lte = toDate;
    filter.createdAt = createdAt;
  }
  let query: any = Order.find(filter).sort({ createdAt: -1 });
  if (typeof query.skip === "function") query = query.skip(skip);
  if (typeof query.limit === "function") query = query.limit(limit);
  const orders = await query.lean();
  response.json(orders.map(serializeDashboardOrder));
}));

dashboardOrderRouter.patch("/orders/:id/status", requirePermission("orders", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const orderId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return void response.status(400).json({ message: "Invalid order ID" });
  }

  const parsed = updateOrderStatusSchema.parse(request.body);
  const user = getUser(request);

  const existing = await Order.findOne({ _id: orderId, tenantId: user.tenantId }).lean();
  if (!existing) {
    return void response.status(404).json({ message: "Order not found" });
  }
  if (isStaleUpdate((existing as any)?.updatedAt, parsed.expectedUpdatedAt)) {
    return void response.status(409).json(conflictResponseBody(serializeDashboardOrder(existing as any)));
  }

  const expectedDate = parseExpectedUpdatedAt(parsed.expectedUpdatedAt);
  const orderFilter: Record<string, unknown> = { _id: orderId, tenantId: user.tenantId };
  if (expectedDate && (existing as any)?.updatedAt) {
    orderFilter.updatedAt = expectedDate;
  }

  const updated = await Order.findOneAndUpdate(
    orderFilter,
    { $set: { status: parsed.status } },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    if (expectedDate) {
      const latest = await Order.findOne({ _id: orderId, tenantId: user.tenantId }).lean();
      if (latest) return void response.status(409).json(conflictResponseBody(serializeDashboardOrder(latest as any)));
    }
    return void response.status(404).json({ message: "Order not found" });
  }

  await recordAudit({
    user,
    action: "status_change",
    entity: "order",
    entityId: updated._id,
    summary: `Order ${updated.reference} status changed from ${existing.status} to ${updated.status}`,
    before: { status: existing.status },
    after: { status: updated.status },
    metadata: {
      reference: updated.reference,
      fromStatus: existing.status,
      toStatus: updated.status,
      actorRole: user.role,
    },
  });

  await bumpMenuCacheVersion(user.tenantId);
  response.json(serializeDashboardOrder(updated));
}));
