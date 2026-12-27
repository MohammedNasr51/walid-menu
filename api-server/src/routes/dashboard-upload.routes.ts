import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../middleware/async-handler.ts";
import { requireAnyPermission, requireAuth, requirePasswordReady } from "../middleware/auth.ts";
import { getVisitorIpKey } from "../middleware/rate-limit-ip.ts";
import { ImageUploadError, uploadImageToCloudflare, type UploadFolder } from "../cloudflare-storage.ts";
import { cleanupUnusedTenantImage } from "../media-cleanup.ts";
import { hasSectionPermission, type SectionKey } from "../permissions.ts";
import type { AuthenticatedRequest } from "../types.ts";

const ALLOWED_FOLDERS = new Set<UploadFolder>(["products", "offers", "branding"]);

const uploadLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getVisitorIpKey,
  message: { message: "Too many image uploads, please try again shortly" },
});

export const dashboardUploadRouter = Router();

dashboardUploadRouter.post(
  "/uploads/image",
  requireAuth,
  requirePasswordReady,
  uploadLimiter,
  express.raw({
    type: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
      "image/gif",
      "application/octet-stream",
    ],
    limit: "9mb",
  }),
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const rawFolder = String(request.query.folder || "products").trim().toLowerCase();
    const folder: UploadFolder = ALLOWED_FOLDERS.has(rawFolder as UploadFolder)
      ? (rawFolder as UploadFolder)
      : "products";
    const requiredSection: SectionKey = folder === "branding"
      ? "branding"
      : folder === "offers"
        ? "offers"
        : "products";
    if (!hasSectionPermission(request.user, requiredSection, "edit")) {
      return void response.status(403).json({
        message: "You do not have permission for this section",
        code: "PERMISSION_DENIED",
        section: requiredSection,
        required: "edit",
      });
    }

    const rawBody = request.body;
    const buffer =
      rawBody instanceof Uint8Array
        ? rawBody
        : Buffer.isBuffer(rawBody)
          ? rawBody
          : new Uint8Array(0);

    try {
      const uploaded = await uploadImageToCloudflare({
        tenantId: String(request.user!.tenantId),
        folder,
        buffer,
        declaredContentType: request.headers["content-type"],
      });
      response.status(201).json(uploaded);
    } catch (error) {
      if (error instanceof ImageUploadError) {
        return void response.status(error.status).json({ message: error.message });
      }
      throw error;
    }
  }),
);

dashboardUploadRouter.delete(
  "/uploads/image",
  requireAuth,
  requirePasswordReady,
  requireAnyPermission([["products", "edit"], ["offers", "edit"], ["branding", "edit"]]),
  asyncHandler(async (request: AuthenticatedRequest, response) => {
    const imageUrl = typeof request.body?.url === "string"
      ? request.body.url
      : typeof request.query.url === "string"
        ? request.query.url
        : "";
    if (!imageUrl.trim()) {
      return void response.status(400).json({ message: "Image URL is required" });
    }

    const deleted = await cleanupUnusedTenantImage({
      tenantId: request.user!.tenantId,
      imageUrl,
    });
    response.json({ deleted });
  }),
);
