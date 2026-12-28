import { deleteImageFromCloudflare, extractTenantR2ObjectKey } from "./cloudflare-storage.ts";
import { Branding, Category, Offer, Product } from "./models.ts";

export async function cleanupUnusedTenantImage(params: {
  tenantId: unknown;
  imageUrl?: string | null;
  excludeProductId?: unknown;
  excludeOfferId?: unknown;
}): Promise<boolean> {
  const tenantIdStr = String(params.tenantId ?? "");
  const trimmedUrl = typeof params.imageUrl === "string" ? params.imageUrl.trim() : "";
  if (!trimmedUrl) return false;

  // Fast exit when URL is not a tenant-scoped Cloudflare R2 object or R2 is not configured.
  const objectKey = extractTenantR2ObjectKey(trimmedUrl, tenantIdStr);
  if (!objectKey) return false;

  try {
    const productFilter: Record<string, unknown> = {
      tenantId: params.tenantId,
      deletedAt: null,
      image: trimmedUrl,
    };
    if (params.excludeProductId) {
      productFilter._id = { $ne: params.excludeProductId };
    }

    const offerFilter: Record<string, unknown> = {
      tenantId: params.tenantId,
      image: trimmedUrl,
    };
    if (params.excludeOfferId) {
      offerFilter._id = { $ne: params.excludeOfferId };
    }

    const [productRefs, categoryRefs, offerRefs, brandingRefs] = await Promise.all([
      Product.countDocuments(productFilter),
      Category.countDocuments({
        tenantId: params.tenantId,
        deletedAt: null,
        image: trimmedUrl,
      }),
      Offer.countDocuments(offerFilter),
      Branding.countDocuments({
        tenantId: params.tenantId,
        $or: [{ logo: trimmedUrl }, { "hero.logo": trimmedUrl }, { coverImage: trimmedUrl }],
      }),
    ]);

    if (productRefs + categoryRefs + offerRefs + brandingRefs > 0) {
      return false;
    }

    return await deleteImageFromCloudflare({
      tenantId: tenantIdStr,
      imageUrl: trimmedUrl,
    });
  } catch (error) {
    console.warn("Failed to delete unused R2 image:", error instanceof Error ? error.message : error);
    return false;
  }
}
