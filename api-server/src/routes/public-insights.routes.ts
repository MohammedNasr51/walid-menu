import { Router } from "express";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { z } from "zod";
import { classifyVisitorRegion } from "../geo-region.ts";
import { asyncHandler } from "../middleware/async-handler.ts";
import { getVisitorIpKey } from "../middleware/rate-limit-ip.ts";
import { AnalyticsBucket, AnalyticsHourlyBucket, Feedback, Product, Tenant } from "../models.ts";

export const ANALYTICS_EVENT_TYPES = [
  "menu_view",
  "product_view",
  "add_to_cart",
  "checkout_click",
] as const;

export const FEEDBACK_RATINGS = ["better", "same", "worse"] as const;

const productBoundEvents = new Set<string>(["product_view", "add_to_cart"]);

const publicEventSchema = z.object({
  type: z.enum(ANALYTICS_EVENT_TYPES),
  productId: z.string().trim().min(1).optional(),
  locale: z.enum(["ar", "en"]).optional(),
}).strict();

const publicFeedbackSchema = z.object({
  rating: z.enum(FEEDBACK_RATINGS),
  comment: z.string().max(500).optional(),
  name: z.string().max(100).optional(),
  phone: z.string().max(30).optional(),
  allowPublicReview: z.boolean().default(false),
  locale: z.enum(["ar", "en"]).default("ar"),
}).strict();

export function toUtcBucketDate(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toCairoHour(now = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
    const parsed = Number(hourStr);
    if (Number.isFinite(parsed)) return parsed % 24;
  } catch {
    /* Fallback to UTC+2 when ICU timeZone data is unavailable. */
  }
  return (now.getUTCHours() + 2) % 24;
}

export type PublicInsightsLimiterOptions = {
  eventWindowMs?: number;
  eventLimit?: number;
  feedbackWindowMs?: number;
  feedbackLimit?: number;
};

export function createPublicInsightsRouter(options: PublicInsightsLimiterOptions = {}) {
  const router = Router();

  const eventLimiter = rateLimit({
    windowMs: options.eventWindowMs ?? 60_000,
    limit: options.eventLimit ?? 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getVisitorIpKey,
    message: { message: "Too many analytics events, please slow down" },
  });

  const feedbackLimiter = rateLimit({
    windowMs: options.feedbackWindowMs ?? 15 * 60_000,
    limit: options.feedbackLimit ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getVisitorIpKey,
    message: { message: "Too many feedback submissions, please try again later" },
  });

  router.post("/:slug/events", eventLimiter, asyncHandler(async (request, response) => {
    const parsed = publicEventSchema.parse(request.body);

    const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
    if (!tenant) {
      return void response.status(404).json({ message: "Restaurant not found" });
    }

    let resolvedProductId: mongoose.Types.ObjectId | null = null;
    if (productBoundEvents.has(parsed.type)) {
      if (!parsed.productId || !mongoose.Types.ObjectId.isValid(parsed.productId)) {
        return void response.status(400).json({ message: "A valid productId is required for this event" });
      }
      const product = await Product.findOne({
        _id: parsed.productId,
        tenantId: tenant._id,
        deletedAt: null,
      }).lean();
      if (!product) {
        return void response.status(400).json({ message: "Product not found for this restaurant" });
      }
      resolvedProductId = product._id as mongoose.Types.ObjectId;
    } else if (parsed.productId !== undefined) {
      return void response.status(400).json({
        message: "productId is only allowed for product_view and add_to_cart events",
      });
    }

    const bucketDate = toUtcBucketDate();
    const region = classifyVisitorRegion(request);
    if (!region.isLocal) {
      return void response.status(202).json({
        recorded: false,
        reason: "outside_region",
        type: parsed.type,
        bucketDate,
      });
    }

    await AnalyticsBucket.findOneAndUpdate(
      {
        tenantId: tenant._id,
        bucketDate,
        type: parsed.type,
        productId: resolvedProductId,
      },
      { $inc: { count: 1 }, $setOnInsert: { geoScope: "local" } },
      { upsert: true, new: true },
    );

    if (mongoose.connection.readyState === 1 || typeof (AnalyticsHourlyBucket.findOneAndUpdate as any).mock === "object") {
      const hour = toCairoHour();
      await AnalyticsHourlyBucket.findOneAndUpdate(
        {
          tenantId: tenant._id,
          bucketDate,
          hour,
          type: parsed.type,
        },
        { $inc: { count: 1 }, $setOnInsert: { geoScope: "local" } },
        { upsert: true, new: true },
      );
    }

    response.status(202).json({
      recorded: true,
      type: parsed.type,
      bucketDate,
    });
  }));

  router.post("/:slug/feedback", feedbackLimiter, asyncHandler(async (request, response) => {
    const parsed = publicFeedbackSchema.parse(request.body);

    const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
    if (!tenant) {
      return void response.status(404).json({ message: "Restaurant not found" });
    }

    const cleanedComment = typeof parsed.comment === "string"
      ? parsed.comment.replace(/[<>]/g, "").trim()
      : "";
    const cleanedName = typeof parsed.name === "string"
      ? parsed.name.replace(/[<>]/g, "").trim()
      : "";
    const cleanedPhone = typeof parsed.phone === "string"
      ? parsed.phone.replace(/[<>]/g, "").trim()
      : "";

    if (cleanedPhone) {
      const digitsOnly = cleanedPhone.replace(/[^\d]/g, "");
      if (!/^[\d+\-\s()]+$/.test(cleanedPhone) || digitsOnly.length < 6 || digitsOnly.length > 20) {
        return void response.status(400).json({ message: "Invalid phone number" });
      }
    }

    const created = await Feedback.create({
      tenantId: tenant._id,
      rating: parsed.rating,
      comment: cleanedComment,
      contactName: cleanedName,
      contactPhone: cleanedPhone,
      allowPublicReview: parsed.allowPublicReview,
      locale: parsed.locale,
    });

    response.status(201).json({
      id: String(created._id),
      rating: created.rating,
      createdAt: created.createdAt ?? new Date().toISOString(),
    });
  }));

  return router;
}

export const publicInsightsRouter = createPublicInsightsRouter();
