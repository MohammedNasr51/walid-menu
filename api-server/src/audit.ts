import { AuditLog } from "./models.ts";
import type { AuthenticatedUser } from "./types.ts";

export type AuditEntity =
  | "branding"
  | "category"
  | "product"
  | "location"
  | "order"
  | "ordering_settings"
  | "staff"
  | "role"
  | "offer"
  | "feedback"
  | "publication";

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "duplicate"
  | "status_change"
  | "disable"
  | "enable"
  | "password_reset"
  | "password_change"
  | "publish";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "temporarypassword",
  "newpassword",
  "currentpassword",
  "token",
  "accesstoken",
  "refreshtoken",
  "jwt",
  "cookie",
  "cookies",
  "secret",
  "authorization",
  "tokenversion",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "boolean" || typeof value === "number") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    if (value.startsWith("data:image/")) return "[image-data]";
    return value.length > 160 ? `${value.slice(0, 157)}...` : value;
  }
  if (depth >= 3) return "[truncated]";
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((entry) => sanitizeAuditValue(entry, depth + 1));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
      if (entry === undefined) continue;
      out[key] = sanitizeAuditValue(entry, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function pickAuditFields(
  source: Record<string, any> | null | undefined,
  fields: readonly string[],
): Record<string, unknown> | null {
  if (!source) return null;
  const picked: Record<string, unknown> = {};
  for (const field of fields) {
    if (source[field] !== undefined) {
      picked[field] = sanitizeAuditValue(source[field]);
    }
  }
  return Object.keys(picked).length > 0 ? picked : null;
}

export function diffAuditFields(
  beforeDoc: Record<string, any> | null | undefined,
  afterDoc: Record<string, any> | null | undefined,
  fields: readonly string[],
): { before: Record<string, unknown> | null; after: Record<string, unknown> | null } {
  const beforeDiff: Record<string, unknown> = {};
  const afterDiff: Record<string, unknown> = {};

  for (const field of fields) {
    const beforeVal = sanitizeAuditValue(beforeDoc?.[field]);
    const afterVal = sanitizeAuditValue(afterDoc?.[field]);
    if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
      if (beforeVal !== undefined) beforeDiff[field] = beforeVal;
      if (afterVal !== undefined) afterDiff[field] = afterVal;
    }
  }

  return {
    before: Object.keys(beforeDiff).length > 0 ? beforeDiff : null,
    after: Object.keys(afterDiff).length > 0 ? afterDiff : null,
  };
}

export const ENTITY_AUDIT_FIELDS: Record<string, readonly string[]> = {
  branding: [
    "businessName",
    "slogan",
    "logo",
    "coverImage",
    "primaryColor",
    "secondaryColor",
    "backgroundColor",
    "arabicFont",
    "englishFont",
    "cardStyle",
    "layout",
    "showProductImages",
    "showSmartBadges",
    "hero",
    "footer",
  ],
  category: ["name", "description", "sortOrder", "visible", "deletedAt"],
  product: [
    "name",
    "categoryId",
    "salesUnit",
    "basePrice",
    "oldPrice",
    "discount",
    "variantGroups",
    "extraGroups",
    "available",
    "featured",
    "sortOrder",
    "deletedAt",
  ],
  location: ["label", "address", "phone", "mapUrl", "openingHours", "sortOrder", "visible"],
  order: ["reference", "status", "total"],
  ordering_settings: ["orderingWhatsapp", "socialLinks"],
  staff: ["name", "email", "role", "customRoleName", "active", "mustChangePassword"],
  role: ["name", "description", "permissions"],
  offer: ["title", "description", "badge", "discount", "validFrom", "validTo", "active", "sortOrder"],
  publication: ["status", "version"],
};

export function normalizeAuditEntity(entity?: string | null): string {
  const raw = (entity ?? "").trim().toLowerCase();
  if (raw === "branding") return "branding";
  if (raw === "categories" || raw === "category") return "category";
  if (raw === "products" || raw === "product") return "product";
  if (raw === "locations" || raw === "location") return "location";
  if (raw === "orders" || raw === "order") return "order";
  if (raw === "orderingsettings" || raw === "ordering_settings") return "ordering_settings";
  if (raw === "staff" || raw === "user" || raw === "users") return "staff";
  if (raw === "role" || raw === "roles") return "role";
  if (raw === "offer" || raw === "offers") return "offer";
  if (raw === "publication" || raw === "menupublication") return "publication";
  return raw || "unknown";
}

export function entityQueryAliases(entity: string): string[] {
  switch (normalizeAuditEntity(entity)) {
    case "branding":
      return ["branding", "Branding"];
    case "category":
      return ["category", "categories", "Category"];
    case "product":
      return ["product", "products", "Product"];
    case "location":
      return ["location", "locations", "Location"];
    case "order":
      return ["order", "orders", "Order"];
    case "ordering_settings":
      return ["ordering_settings", "OrderingSettings"];
    case "staff":
      return ["staff", "User", "users"];
    case "role":
      return ["role", "roles", "Role"];
    case "offer":
      return ["offer", "offers", "Offer"];
    case "publication":
      return ["publication", "MenuPublication"];
    default:
      return [entity];
  }
}

export async function recordAudit(params: {
  user: AuthenticatedUser;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: unknown;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}) {
  const { user, action, entity, entityId, summary, before, after, metadata } = params;
  return AuditLog.create({
    tenantId: user.tenantId,
    userId: user._id,
    actorName: user.name || "",
    actorEmail: user.email || "",
    actorRole: user.role || "",
    actorRoleName: user.customRoleName || "",
    action,
    entity,
    entityId,
    summary: summary.slice(0, 240),
    before: before ? sanitizeAuditValue(before) : null,
    after: after ? sanitizeAuditValue(after) : null,
    metadata: metadata ? sanitizeAuditValue(metadata) : undefined,
  });
}
