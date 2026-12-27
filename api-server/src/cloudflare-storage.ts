import crypto from "node:crypto";
import { MAX_IMAGE_UPLOAD_BYTES } from "./config.ts";

export type UploadFolder = "products" | "offers" | "branding";

export type UploadedImageResult = {
  url: string;
  key: string;
  provider: "cloudflare-r2" | "cloudflare-images";
  mimeType: string;
  bytes: number;
};

export class ImageUploadError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ImageUploadError";
    this.status = status;
  }
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export function detectImageMimeType(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  // AVIF: ....ftypavif or ....ftypavis
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    bytes[8] === 0x61 &&
    bytes[9] === 0x76 &&
    bytes[10] === 0x69 &&
    (bytes[11] === 0x66 || bytes[11] === 0x73)
  ) {
    return "image/avif";
  }
  return null;
}

export function validateImageUpload(buffer: Uint8Array, declaredContentType?: string): { mimeType: string; ext: string } {
  if (!buffer || buffer.byteLength === 0) {
    throw new ImageUploadError(400, "Image file is empty");
  }
  if (buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageUploadError(413, "Image size must be 8 MB or smaller");
  }

  const normalizedDeclared = (declaredContentType || "").split(";")[0].trim().toLowerCase();
  if (normalizedDeclared && !ALLOWED_MIME_EXT[normalizedDeclared]) {
    throw new ImageUploadError(400, "Unsupported image format. Use JPG, PNG, WebP, AVIF, or GIF");
  }

  const detected = detectImageMimeType(buffer);
  if (!detected || !ALLOWED_MIME_EXT[detected]) {
    throw new ImageUploadError(400, "Invalid image file. Upload a genuine JPG, PNG, WebP, AVIF, or GIF image");
  }

  return { mimeType: detected, ext: ALLOWED_MIME_EXT[detected] };
}

export function getCloudflareStorageConfig() {
  const accountId = (process.env.CF_ACCOUNT_ID || "").trim();
  const r2Bucket = (process.env.CF_R2_BUCKET || "").trim();
  const r2Token = (process.env.CF_R2_API_TOKEN || process.env.CF_API_TOKEN || "").trim();
  const r2PublicUrl = (process.env.CF_R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const r2LegacyPublicUrls = (process.env.CF_R2_LEGACY_PUBLIC_URLS || "")
    .split(",")
    .map((u) => u.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const imagesToken = (process.env.CF_IMAGES_API_TOKEN || "").trim();
  return { accountId, r2Bucket, r2Token, r2PublicUrl, r2LegacyPublicUrls, imagesToken };
}

export async function uploadImageToCloudflare(params: {
  tenantId: string;
  folder: UploadFolder;
  buffer: Uint8Array;
  declaredContentType?: string;
}): Promise<UploadedImageResult> {
  const { mimeType, ext } = validateImageUpload(params.buffer, params.declaredContentType);
  const cfg = getCloudflareStorageConfig();

  // Prefer Cloudflare R2 (free tier 10 GB/mo, zero egress fees)
  if (cfg.accountId && cfg.r2Bucket && cfg.r2Token && cfg.r2PublicUrl) {
    const safeTenant = params.tenantId.replace(/[^a-zA-Z0-9_-]/g, "");
    const objectKey = `tenants/${safeTenant}/${params.folder}/${crypto.randomUUID()}.${ext}`;
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/r2/buckets/${encodeURIComponent(cfg.r2Bucket)}/objects/${objectKey}`;

    const bodyBytes = new Uint8Array(params.buffer.byteLength);
    bodyBytes.set(params.buffer);

    const res = await fetch(endpoint, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfg.r2Token}`,
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
      body: bodyBytes,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new ImageUploadError(502, `Cloudflare R2 upload failed (${res.status})${detail ? `: ${detail.slice(0, 140)}` : ""}`);
    }

    return {
      url: `${cfg.r2PublicUrl}/${objectKey}`,
      key: objectKey,
      provider: "cloudflare-r2",
      mimeType,
      bytes: params.buffer.byteLength,
    };
  }

  // Optional fallback: Cloudflare Images API
  if (cfg.accountId && cfg.imagesToken) {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/images/v1`;
    const bodyBytes = new Uint8Array(params.buffer.byteLength);
    bodyBytes.set(params.buffer);
    const form = new FormData();
    form.append("file", new Blob([bodyBytes], { type: mimeType }), `${params.folder}-${crypto.randomUUID()}.${ext}`);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.imagesToken}` },
      body: form,
    });

    const data = (await res.json().catch(() => null)) as {
      success?: boolean;
      result?: { id?: string; variants?: string[] };
      errors?: Array<{ message?: string }>;
    } | null;

    const variantUrl = data?.result?.variants?.[0];
    if (!res.ok || !data?.success || !variantUrl) {
      const errMsg = data?.errors?.[0]?.message || `HTTP ${res.status}`;
      throw new ImageUploadError(502, `Cloudflare Images upload failed: ${errMsg}`);
    }

    return {
      url: variantUrl,
      key: data.result?.id || "",
      provider: "cloudflare-images",
      mimeType,
      bytes: params.buffer.byteLength,
    };
  }

  throw new ImageUploadError(
    503,
    "Cloudflare image storage is not configured on the server. Set CF_ACCOUNT_ID, CF_R2_BUCKET, CF_R2_API_TOKEN, and CF_R2_PUBLIC_URL.",
  );
}

const VALID_TENANT_R2_KEY = /^tenants\/([a-zA-Z0-9_-]+)\/(products|offers|branding)\/[a-zA-Z0-9._-]+$/;

export function extractTenantR2ObjectKey(imageUrl: string | null | undefined, tenantId: string): string | null {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  const cfg = getCloudflareStorageConfig();
  const allowedBaseUrls = [cfg.r2PublicUrl, ...cfg.r2LegacyPublicUrls].filter(Boolean);
  if (allowedBaseUrls.length === 0) return null;

  let parsedImage: URL;
  try {
    parsedImage = new URL(imageUrl.trim());
  } catch {
    return null;
  }

  let matchedBase: URL | null = null;
  for (const baseUrl of allowedBaseUrls) {
    try {
      const candidate = new URL(baseUrl);
      if (parsedImage.origin.toLowerCase() === candidate.origin.toLowerCase()) {
        matchedBase = candidate;
        break;
      }
    } catch {
      // Ignore malformed legacy URL entries
    }
  }
  if (!matchedBase) return null;

  const basePath = matchedBase.pathname.replace(/\/+$/, "");
  const imagePath = parsedImage.pathname;
  const expectedPrefix = `${basePath}/`;
  if (!imagePath.startsWith(expectedPrefix)) return null;

  const rawKey = decodeURIComponent(imagePath.slice(expectedPrefix.length));
  if (!rawKey || rawKey.includes("..") || rawKey.includes("\\")) return null;

  const match = VALID_TENANT_R2_KEY.exec(rawKey);
  if (!match) return null;

  const safeTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeTenant || match[1] !== safeTenant) return null;

  return rawKey;
}

export async function deleteImageFromCloudflare(params: {
  tenantId: string;
  imageUrl?: string | null;
}): Promise<boolean> {
  const objectKey = extractTenantR2ObjectKey(params.imageUrl, params.tenantId);
  if (!objectKey) return false;

  const cfg = getCloudflareStorageConfig();
  if (!cfg.accountId || !cfg.r2Bucket || !cfg.r2Token) return false;

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/r2/buckets/${encodeURIComponent(cfg.r2Bucket)}/objects/${objectKey}`;
  const res = await fetch(endpoint, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${cfg.r2Token}`,
    },
  });

  if (res.status === 404) return true;
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new ImageUploadError(502, `Cloudflare R2 delete failed (${res.status})${detail ? `: ${detail.slice(0, 140)}` : ""}`);
  }
  return true;
}
