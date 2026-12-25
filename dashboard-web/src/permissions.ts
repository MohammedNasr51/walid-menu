import type { PageId, PermissionLevel, PermissionsMap, SectionKey, User } from "./types";

export type SectionDefinition = {
  key: SectionKey;
  label: string;
  hint: string;
  readOnly?: boolean;
  pageId: PageId;
};

export const SECTION_DEFINITIONS: SectionDefinition[] = [
  { key: "overview", label: "نظرة عامة", hint: "عرض ملخص المنيو والإحصائيات السريعة", pageId: "overview" },
  { key: "orders", label: "الطلبات", hint: "متابعة طلبات واتساب وتأكيدها أو إلغاؤها", pageId: "orders" },
  { key: "categories", label: "الأقسام", hint: "إضافة وتعديل وحذف أقسام القائمة", pageId: "categories" },
  { key: "products", label: "المنتجات", hint: "إدارة المنتجات والأسعار والأحجام والإضافات", pageId: "products" },
  { key: "offers", label: "العروض", hint: "إنشاء وتعديل وترتيب العروض الترويجية", pageId: "offers" },
  { key: "feedback", label: "آراء العملاء", hint: "الاطلاع على تقييمات العملاء واعتمادها للعرض في المنيو", pageId: "feedback" },
  { key: "analytics", label: "التحليلات", hint: "الاطلاع على الزيارات وإحصائيات الطلبات", readOnly: true, pageId: "analytics" },
  { key: "branding", label: "الهوية والتصميم", hint: "تعديل اسم النشاط والشعار والألوان وتذييل الصفحة", pageId: "branding" },
  { key: "locations", label: "الفروع والمواعيد", hint: "إدارة عناوين وأرقام الفروع ومواعيد التوصيل", pageId: "locations" },
  { key: "ordering_settings", label: "واتساب والسوشيال", hint: "تعديل رقم واتساب الطلبات وروابط السوشيال ميديا", pageId: "ordering-settings" },
  { key: "qr", label: "رمز QR للمنيو", hint: "عرض وتحميل رمز QR للمنيو", readOnly: true, pageId: "qr" },
  { key: "staff", label: "الموظفون", hint: "عرض أو إضافة الموظفين وتعيين أدوارهم", pageId: "staff" },
  { key: "audit_logs", label: "سجل النشاط", hint: "الاطلاع على سجل التعديلات والرقابة", readOnly: true, pageId: "audit-logs" },
];

export const FULL_ADMIN_PERMISSIONS: PermissionsMap = {
  overview: "edit",
  branding: "edit",
  categories: "edit",
  products: "edit",
  offers: "edit",
  orders: "edit",
  ordering_settings: "edit",
  analytics: "view",
  feedback: "edit",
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
  feedback: "edit",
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

export const ROLE_PRESETS: Array<{ id: string; label: string; description: string; permissions: PermissionsMap }> = [
  {
    id: "editor",
    label: "محرر افتراضي",
    description: "إدارة كاملة للمنيو والطلبات والعروض والتقييمات بدون صلاحيات الموظفين",
    permissions: { ...DEFAULT_EDITOR_PERMISSIONS },
  },
  {
    id: "cashier",
    label: "كاشير وطلبات",
    description: "متابعة طلبات واتساب وتحديث حالتها مع عرض المنتجات والعروض",
    permissions: {
      ...EMPTY_PERMISSIONS,
      overview: "view",
      orders: "edit",
      products: "view",
      offers: "view",
      qr: "view",
    },
  },
  {
    id: "catalog",
    label: "إدارة المنيو والعروض",
    description: "إضافة وتعديل الأقسام والمنتجات والعروض والفروع مع عرض التحليلات",
    permissions: {
      ...EMPTY_PERMISSIONS,
      overview: "edit",
      categories: "edit",
      products: "edit",
      offers: "edit",
      locations: "edit",
      analytics: "view",
    },
  },
  {
    id: "viewer",
    label: "عرض فقط للكل",
    description: "الاطلاع على جميع أقسام لوحة التحكم والبيانات دون إمكانية التعديل",
    permissions: {
      overview: "view",
      branding: "view",
      categories: "view",
      products: "view",
      offers: "view",
      orders: "view",
      ordering_settings: "view",
      analytics: "view",
      feedback: "view",
      locations: "view",
      qr: "view",
      staff: "none",
      audit_logs: "none",
    },
  },
  {
    id: "clear",
    label: "مسح الكل",
    description: "",
    permissions: { ...EMPTY_PERMISSIONS },
  },
];

export function isSuperAdmin(user?: Pick<User, "role" | "isSuperAdmin"> | null): boolean {
  if (!user) return false;
  return Boolean(user.isSuperAdmin) || user.role === "owner" || user.role === "super-admin";
}

export function getUserPermissions(user?: User | null): PermissionsMap {
  if (!user) return EMPTY_PERMISSIONS;
  if (isSuperAdmin(user)) return FULL_ADMIN_PERMISSIONS;
  if (user.permissions) return user.permissions;
  return DEFAULT_EDITOR_PERMISSIONS;
}

const LEVEL_RANK: Record<PermissionLevel, number> = {
  none: 0,
  view: 1,
  edit: 2,
};

export function canViewSection(user: User | null | undefined, section: SectionKey): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const level = getUserPermissions(user)[section] ?? "none";
  return LEVEL_RANK[level] >= LEVEL_RANK.view;
}

export function canEditSection(user: User | null | undefined, section: SectionKey): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const level = getUserPermissions(user)[section] ?? "none";
  return LEVEL_RANK[level] >= LEVEL_RANK.edit;
}

export function getDisplayRoleLabel(actor: { role?: string; customRoleName?: string; roleName?: string }): string {
  const custom = (actor.customRoleName || actor.roleName || "").trim();
  if (custom) return custom;
  if (actor.role === "super-admin") return "المشرف العام";
  if (actor.role === "owner") return "المدير";
  if (actor.role === "editor") return "محرر";
  return actor.role || "غير محدد";
}

export function getFirstAllowedPage(user?: User | null): PageId {
  if (!user) return "account";
  for (const def of SECTION_DEFINITIONS) {
    if (canViewSection(user, def.key)) return def.pageId;
  }
  return "account";
}

export function formatPermissionSummary(permissions: PermissionsMap): string {
  const active = SECTION_DEFINITIONS.filter((s) => (permissions[s.key] ?? "none") !== "none");
  if (active.length === 0) return "بدون صلاحيات حالياً";
  return active
    .map((s) => `${s.label} (${permissions[s.key] === "edit" ? "عرض وتعديل" : "عرض فقط"})`)
    .join(" · ");
}
