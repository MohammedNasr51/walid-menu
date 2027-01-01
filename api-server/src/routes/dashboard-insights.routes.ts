import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { recordAudit } from "../audit.ts";
import { bumpMenuCacheVersion } from "../menu-cache.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAuth, requirePasswordReady, requirePermission } from "../middleware/auth.ts";
import { AnalyticsBucket, AnalyticsHourlyBucket, Feedback, Order, Product } from "../models.ts";
import type { AuthenticatedRequest } from "../types.ts";
import { toUtcBucketDate } from "./public-insights.routes.ts";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const dateRangeQuerySchema = z.object({
  from: z.string().regex(DATE_REGEX, "Invalid 'from' date; expected YYYY-MM-DD").optional(),
  to: z.string().regex(DATE_REGEX, "Invalid 'to' date; expected YYYY-MM-DD").optional(),
});

const feedbackQuerySchema = dateRangeQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

function parseUtcDateStart(dateStr: string): Date | null {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || toUtcBucketDate(date) !== dateStr) return null;
  return date;
}

function parseUtcDateEnd(dateStr: string): Date | null {
  const start = parseUtcDateStart(dateStr);
  if (!start) return null;
  return new Date(`${dateStr}T23:59:59.999Z`);
}

function defaultRangeDays(daysBack: number): { from: string; to: string } {
  const now = new Date();
  const to = toUtcBucketDate(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (daysBack - 1)));
  return { from: toUtcBucketDate(start), to };
}

function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundPercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round(((part / total) * 100 + Number.EPSILON) * 10) / 10;
}

export const dashboardInsightsRouter = Router();
dashboardInsightsRouter.use(requireAuth, requirePasswordReady);

dashboardInsightsRouter.get("/analytics", requirePermission("analytics", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const query = dateRangeQuerySchema.parse(request.query);
  const defaults = defaultRangeDays(30);
  const from = query.from ?? defaults.from;
  const to = query.to ?? defaults.to;

  const fromDate = parseUtcDateStart(from);
  const toDate = parseUtcDateEnd(to);
  if (!fromDate || !toDate) {
    return void response.status(400).json({ message: "Invalid calendar date in range" });
  }
  if (fromDate.getTime() > toDate.getTime()) {
    return void response.status(400).json({ message: "'from' date must be on or before 'to' date" });
  }
  const daySpan = Math.ceil((toDate.getTime() - fromDate.getTime()) / 86_400_000);
  if (daySpan > 366) {
    return void response.status(400).json({ message: "Date range cannot exceed 366 days" });
  }

  const tenantId = request.user!.tenantId;

  const isSingleDay = from === to;
  const canQueryHourly =
    isSingleDay &&
    (mongoose.connection.readyState === 1 || typeof (AnalyticsHourlyBucket.find as any).mock === "object");

  const [buckets, orders, hourlyBuckets] = await Promise.all([
    AnalyticsBucket.find(
      {
        tenantId,
        bucketDate: { $gte: from, $lte: to },
        geoScope: { $ne: "outside" },
      },
      { bucketDate: 1, type: 1, productId: 1, count: 1 },
    ).lean(),
    Order.find(
      {
        tenantId,
        createdAt: { $gte: fromDate, $lte: toDate },
      },
      {
        status: 1,
        "items.productId": 1,
        "items.name": 1,
        "items.salesUnit": 1,
        "items.quantity": 1,
      },
    ).lean(),
    canQueryHourly
      ? AnalyticsHourlyBucket.find(
          {
            tenantId,
            bucketDate: from,
            geoScope: { $ne: "outside" },
          },
          { hour: 1, type: 1, count: 1 },
        ).lean()
      : Promise.resolve([]),
  ]);

  let menuViews = 0;
  let productViews = 0;
  let addToCart = 0;
  let checkoutClicks = 0;

  const dailyMap = new Map<
    string,
    { date: string; menuViews: number; productViews: number; addToCart: number; checkoutClicks: number }
  >();
  const interestMap = new Map<string, { productViews: number; addToCart: number }>();

  for (const bucket of buckets as Array<Record<string, any>>) {
    const count = Number(bucket.count) || 0;
    const date = String(bucket.bucketDate);
    if (!dailyMap.has(date)) {
      dailyMap.set(date, { date, menuViews: 0, productViews: 0, addToCart: 0, checkoutClicks: 0 });
    }
    const dayEntry = dailyMap.get(date)!;

    if (bucket.type === "menu_view") {
      menuViews += count;
      dayEntry.menuViews += count;
    } else if (bucket.type === "product_view") {
      productViews += count;
      dayEntry.productViews += count;
      if (bucket.productId) {
        const key = String(bucket.productId);
        const current = interestMap.get(key) ?? { productViews: 0, addToCart: 0 };
        current.productViews += count;
        interestMap.set(key, current);
      }
    } else if (bucket.type === "add_to_cart") {
      addToCart += count;
      dayEntry.addToCart += count;
      if (bucket.productId) {
        const key = String(bucket.productId);
        const current = interestMap.get(key) ?? { productViews: 0, addToCart: 0 };
        current.addToCart += count;
        interestMap.set(key, current);
      }
    } else if (bucket.type === "checkout_click") {
      checkoutClicks += count;
      dayEntry.checkoutClicks += count;
    }
  }

  let confirmedOrders = 0;
  let cancelledOrders = 0;
  let pendingOrders = 0;

  const requestedMap = new Map<
    string,
    {
      productId: string;
      name: { ar: string; en: string };
      salesUnit: "piece" | "kg";
      orderCount: number;
      confirmedOrderCount: number;
      totalQuantity: number;
      confirmedQuantity: number;
    }
  >();

  for (const order of orders as Array<Record<string, any>>) {
    const isConfirmed = order.status === "confirmed";
    if (isConfirmed) confirmedOrders += 1;
    else if (order.status === "cancelled") cancelledOrders += 1;
    else pendingOrders += 1;

    const seenInOrder = new Set<string>();
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const productId = item.productId ? String(item.productId) : "";
      if (!productId) continue;
      const qty = Number(item.quantity) || 0;
      const existing = requestedMap.get(productId) ?? {
        productId,
        name: {
          ar: typeof item.name?.ar === "string" ? item.name.ar : "",
          en: typeof item.name?.en === "string" ? item.name.en : "",
        },
        salesUnit: item.salesUnit === "kg" ? "kg" : "piece",
        orderCount: 0,
        confirmedOrderCount: 0,
        totalQuantity: 0,
        confirmedQuantity: 0,
      };
      if (!seenInOrder.has(productId)) {
        existing.orderCount += 1;
        if (isConfirmed) existing.confirmedOrderCount += 1;
        seenInOrder.add(productId);
      }
      existing.totalQuantity = roundQuantity(existing.totalQuantity + qty);
      if (isConfirmed) {
        existing.confirmedQuantity = roundQuantity(existing.confirmedQuantity + qty);
      }
      requestedMap.set(productId, existing);
    }
  }

  const interestProductIds = Array.from(interestMap.keys());
  const interestProductsById = new Map<string, Record<string, any>>();
  if (interestProductIds.length > 0) {
    const tenantProducts = await Product.find(
      {
        _id: { $in: interestProductIds },
        tenantId,
      },
      { name: 1 },
    ).lean();
    for (const product of tenantProducts) {
      interestProductsById.set(String(product._id), product);
    }
  }

  const productInterest = Array.from(interestMap.entries())
    .map(([productId, stats]) => {
      const product = interestProductsById.get(productId);
      return {
        productId,
        name: {
          ar: typeof product?.name?.ar === "string" ? product.name.ar : "",
          en: typeof product?.name?.en === "string" ? product.name.en : "",
        },
        productViews: stats.productViews,
        addToCart: stats.addToCart,
      };
    })
    .sort((a, b) => (b.productViews + b.addToCart) - (a.productViews + a.addToCart))
    .slice(0, 10);

  const mostRequestedProducts = Array.from(requestedMap.values())
    .sort((a, b) => b.orderCount - a.orderCount || b.totalQuantity - a.totalQuantity)
    .slice(0, 10);

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  let hourlySeries: Array<{
    hour: number;
    menuViews: number;
    productViews: number;
    addToCart: number;
    checkoutClicks: number;
  }> | undefined;

  if (isSingleDay) {
    const hours = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      menuViews: 0,
      productViews: 0,
      addToCart: 0,
      checkoutClicks: 0,
    }));
    for (const hb of hourlyBuckets as Array<Record<string, any>>) {
      const hour = Number(hb.hour);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
      const count = Number(hb.count) || 0;
      const slot = hours[hour];
      if (hb.type === "menu_view") slot.menuViews += count;
      else if (hb.type === "product_view") slot.productViews += count;
      else if (hb.type === "add_to_cart") slot.addToCart += count;
      else if (hb.type === "checkout_click") slot.checkoutClicks += count;
    }
    hourlySeries = hours;
  }

  response.json({
    range: { from, to },
    regionScope: {
      strictLocalOnly: true,
      center: "المنزلة، الدقهلية",
      radiusKm: 75,
    },
    summary: {
      menuViews,
      productViews,
      addToCart,
      checkoutClicks,
      orderStarts: orders.length,
      confirmedOrders,
      cancelledOrders,
      pendingOrders,
    },
    mostRequestedProducts,
    productInterest,
    dailySeries,
    ...(hourlySeries ? { hourlySeries } : {}),
  });
}));

dashboardInsightsRouter.get("/feedback", requirePermission("feedback", "view"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const query = feedbackQuerySchema.parse(request.query);
  const filter: Record<string, unknown> = { tenantId: request.user!.tenantId };

  if (query.from || query.to) {
    const fromDate = query.from ? parseUtcDateStart(query.from) : null;
    const toDate = query.to ? parseUtcDateEnd(query.to) : null;
    if ((query.from && !fromDate) || (query.to && !toDate)) {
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

  const canAggregate =
    mongoose.connection.readyState === 1 || typeof (Feedback.aggregate as any).mock === "object";

  const counts = { better: 0, same: 0, worse: 0 };
  let total = 0;
  let commentEntries: Array<Record<string, any>>;

  if (canAggregate) {
    const hasDisplayableContentFilter: Record<string, unknown> = {
      ...filter,
      $or: [
        { comment: { $regex: /\S/ } },
        { contactName: { $regex: /\S/ } },
        { contactPhone: { $regex: /\S/ } },
      ],
    };

    const [ratingBuckets, limitedComments] = await Promise.all([
      Feedback.aggregate([
        { $match: filter },
        { $group: { _id: "$rating", count: { $sum: 1 } } },
      ]),
      Feedback.find(hasDisplayableContentFilter)
        .sort({ createdAt: -1 })
        .limit(query.limit)
        .lean(),
    ]);

    for (const bucket of ratingBuckets as Array<{ _id: string; count: number }>) {
      const count = Number(bucket.count) || 0;
      total += count;
      if (bucket._id === "better") counts.better += count;
      else if (bucket._id === "same") counts.same += count;
      else if (bucket._id === "worse") counts.worse += count;
    }
    commentEntries = limitedComments as Array<Record<string, any>>;
  } else {
    const entries = await Feedback.find(filter).sort({ createdAt: -1 }).lean();
    total = entries.length;
    for (const entry of entries as Array<Record<string, any>>) {
      if (entry.rating === "better") counts.better += 1;
      else if (entry.rating === "same") counts.same += 1;
      else if (entry.rating === "worse") counts.worse += 1;
    }
    commentEntries = entries as Array<Record<string, any>>;
  }

  const recentComments: Array<{
    _id: string;
    rating: "better" | "same" | "worse";
    comment: string;
    contactName: string;
    contactPhone: string;
    locale: "ar" | "en";
    allowPublicReview: boolean;
    approvedForPublic: boolean;
    createdAt: unknown;
  }> = [];

  for (const entry of commentEntries) {
    const comment = typeof entry.comment === "string" ? entry.comment.trim() : "";
    const contactName = typeof entry.contactName === "string" ? entry.contactName.trim() : "";
    const contactPhone = typeof entry.contactPhone === "string" ? entry.contactPhone.trim() : "";
    if ((comment || contactName || contactPhone) && recentComments.length < query.limit) {
      recentComments.push({
        _id: String(entry._id),
        rating: entry.rating,
        comment,
        contactName,
        contactPhone,
        locale: entry.locale === "en" ? "en" : "ar",
        allowPublicReview: entry.allowPublicReview === true,
        approvedForPublic: Boolean(entry.approvedForPublic),
        createdAt: entry.createdAt ?? null,
      });
    }
  }

  response.json({
    total,
    counts,
    percentages: {
      better: roundPercent(counts.better, total),
      same: roundPercent(counts.same, total),
      worse: roundPercent(counts.worse, total),
    },
    recentComments,
  });
}));

const approvalSchema = z.object({
  approved: z.boolean(),
}).strict();

dashboardInsightsRouter.patch("/feedback/:id/approval", requirePermission("feedback", "edit"), asyncHandler(async (request: AuthenticatedRequest, response) => {
  const feedbackId = String(request.params.id ?? "");
  if (!mongoose.Types.ObjectId.isValid(feedbackId)) {
    return void response.status(400).json({ message: "Invalid feedback ID" });
  }

  const parsed = approvalSchema.parse(request.body);
  const user = request.user!;

  const beforeDoc = await Feedback.findOne({ _id: feedbackId, tenantId: user.tenantId }).lean();
  if (!beforeDoc) {
    return void response.status(404).json({ message: "Feedback entry not found" });
  }
  if (parsed.approved && beforeDoc.allowPublicReview !== true) {
    return void response.status(403).json({ message: "Customer consent is required to publish this review" });
  }

  const updated = await Feedback.findOneAndUpdate(
    { _id: feedbackId, tenantId: user.tenantId },
    {
      $set: {
        approvedForPublic: parsed.approved,
        approvedAt: parsed.approved ? new Date() : null,
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    return void response.status(404).json({ message: "Feedback entry not found" });
  }

  await recordAudit({
    user,
    action: parsed.approved ? "enable" : "disable",
    entity: "feedback",
    entityId: updated._id,
    summary: parsed.approved ? "Approved guest review for public menu" : "Hid guest review from public menu",
    before: { approvedForPublic: Boolean((beforeDoc as any).approvedForPublic) },
    after: { approvedForPublic: parsed.approved },
  });

  await bumpMenuCacheVersion(user.tenantId);

  response.json({
    _id: String(updated._id),
    approvedForPublic: Boolean((updated as any).approvedForPublic),
    approvedAt: (updated as any).approvedAt ?? null,
  });
}));
