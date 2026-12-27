export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB for HD product & offer photography

function parseTrustProxy(raw: string | undefined): boolean | number | string | string[] {
  const trimmed = (raw ?? "1").trim();
  if (!trimmed || trimmed === "false" || trimmed === "0") return false;
  if (trimmed === "true") return true;
  if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
  if (trimmed.includes(",")) {
    return trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  }
  return trimmed;
}

function parsePositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export const env = {
  host: (process.env.HOST || "127.0.0.1").trim(),
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/waleed_menu",
  mongoMaxPoolSize: parsePositiveInt(process.env.MONGO_MAX_POOL_SIZE, 10, 2, 200),
  mongoMinPoolSize: parsePositiveInt(process.env.MONGO_MIN_POOL_SIZE, 2, 0, 50),
  mongoServerSelectionTimeoutMs: parsePositiveInt(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS, 5000, 1000, 60000),
  mongoSocketTimeoutMs: parsePositiveInt(process.env.MONGO_SOCKET_TIMEOUT_MS, 30000, 5000, 120000),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  menuVersionCacheTtlMs:
    process.env.NODE_ENV === "test"
      ? 0
      : parsePositiveInt(process.env.MENU_VERSION_CACHE_TTL_MS, 5000, 0, 60000),
  jwtSecret: process.env.JWT_SECRET || "development-only-secret-change-me-now",
  clientOrigins: (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://localhost:5174").split(",").map((origin) => origin.trim()).filter(Boolean),
  publicMenuUrl: process.env.PUBLIC_MENU_URL || "http://localhost:5173/waleed-eltantawy",
  isProduction: process.env.NODE_ENV === "production",
  cookieSameSite: (process.env.COOKIE_SAME_SITE || (process.env.NODE_ENV === "production" ? "none" : "lax")) as "lax" | "none" | "strict",
  cfAccountId: (process.env.CF_ACCOUNT_ID || "").trim(),
  cfR2Bucket: (process.env.CF_R2_BUCKET || "").trim(),
  cfR2ApiToken: (process.env.CF_R2_API_TOKEN || process.env.CF_API_TOKEN || "").trim(),
  cfR2PublicUrl: (process.env.CF_R2_PUBLIC_URL || "").trim().replace(/\/+$/, ""),
  cfImagesApiToken: (process.env.CF_IMAGES_API_TOKEN || "").trim(),
};

export function validateProductionEnvironment() {
  if (!env.isProduction) return;
  if (env.jwtSecret === "development-only-secret-change-me-now" || env.jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters in production");
  }
  if (env.mongoUri.includes("127.0.0.1") || env.mongoUri.includes("localhost")) {
    throw new Error("MONGODB_URI must point to a production database");
  }
  if (!env.clientOrigins.every((origin) => origin.startsWith("https://"))) {
    throw new Error("Every production CLIENT_ORIGINS entry must use HTTPS");
  }
}
