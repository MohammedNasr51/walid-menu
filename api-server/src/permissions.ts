import { Role } from "./models.ts";
import type { AuthenticatedUser } from "./types.ts";

export const SECTION_KEYS = [
  "overview",
  "branding",
  "categories",
  "products",
  "offers",
  "orders",
  "ordering_settings",
  "analytics",
  "feedback",
  "locations",
  "qr",
  "staff",
  "audit_logs",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];
export type PermissionLevel = "none" | "view" | "edit";
export type PermissionsMap = Record<SectionKey, PermissionLevel>;

export const READ_ONLY_SECTIONS = new Set<SectionKey>([
  "analytics",
  "feedback",
  "qr",
  "audit_logs",
]);

export const FULL_ADMIN_PERMISSIONS: PermissionsMap = {
  overview: "edit",
  branding: "edit",
  categories: "edit",
  products: "edit",
  offers: "edit",
  orders: "edit",
  ordering_settings: "edit",
  analytics: "view",
  feedback: "view",
  locations: "edit",
  qr: "view",
  staff: "edit",
  audit_logs: "view",
};

export const DEFAULT_EDITOR_PERMISSIONS: PermissionsMap = {
  overview: "edit",
  branding: "edit",
  categories: "edit",
  products: "edit",
  offers: "edit",
  orders: "edit",
  ordering_settings: "view",
  analytics: "view",
  feedback: "view",
  locations: "edit",
  qr: "view",
  staff: "none",
  audit_logs: "none",
};

export const EMPTY_PERMISSIONS: PermissionsMap = {
  overview: "none",
  branding: "none",
  categories: "none",
  products: "none",
  offers: "none",
  orders: "none",
  ordering_settings: "none",
  analytics: "none",
  feedback: "none",
  locations: "none",
  qr: "none",
  staff: "none",
  audit_logs: "none",
};

export function isSuperAdminRole(role?: string): boolean {
  return role === "owner" || role === "super-admin";
}

export function normalizePermissions(raw?: Record<string, unknown> | null): PermissionsMap {
  const out: PermissionsMap = { ...EMPTY_PERMISSIONS };
  if (!raw || typeof raw !== "object") return out;

  for (const section of SECTION_KEYS) {
    const value = raw[section];
    if (value === "view" || value === "edit" || value === "none") {
      if (READ_ONLY_SECTIONS.has(section) && value === "edit") {
        out[section] = "view";
      } else {
        out[section] = value;
      }
    }
  }
  return out;
}

const LEVEL_RANK: Record<PermissionLevel, number> = {
  none: 0,
  view: 1,
  edit: 2,
};

export function hasSectionPermission(
  user: AuthenticatedUser | undefined,
  section: SectionKey,
  required: "view" | "edit",
): boolean {
  if (!user) return false;
  if (isSuperAdminRole(user.role) || user.isSuperAdmin) return true;
  const perms = user.permissions ?? DEFAULT_EDITOR_PERMISSIONS;
  const granted = perms[section] ?? "none";
  return LEVEL_RANK[granted] >= LEVEL_RANK[required];
}

export async function resolveUserAccess(user: Record<string, any>): Promise<{
  permissions: PermissionsMap;
  customRoleId: string | null;
  customRoleName: string;
  isSuperAdmin: boolean;
}> {
  if (isSuperAdminRole(user.role)) {
    return {
      permissions: { ...FULL_ADMIN_PERMISSIONS },
      customRoleId: null,
      customRoleName: "",
      isSuperAdmin: true,
    };
  }

  if (user.customRoleId) {
    const roleDoc = await Role.findOne({
      _id: user.customRoleId,
      tenantId: user.tenantId,
    }).lean() as Record<string, any> | null;
    if (roleDoc) {
      return {
        permissions: normalizePermissions(roleDoc.permissions as Record<string, unknown> | undefined),
        customRoleId: String(roleDoc._id),
        customRoleName: typeof roleDoc.name === "string" ? roleDoc.name : "",
        isSuperAdmin: false,
      };
    }
  }

  return {
    permissions: { ...DEFAULT_EDITOR_PERMISSIONS },
    customRoleId: null,
    customRoleName: "",
    isSuperAdmin: false,
  };
}
