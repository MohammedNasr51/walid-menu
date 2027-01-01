import type { AuditLogEntry } from "./types";

const ENTITY_SINGULAR: Record<string, string> = {
  branding: "إعدادات الهوية",
  category: "القسم",
  product: "المنتج",
  location: "الفرع",
  order: "الطلب",
  ordering_settings: "إعدادات واتساب والتواصل",
  staff: "حساب الموظف",
  role: "الدور",
  offer: "العرض",
  feedback: "تقييم العميل",
  publication: "نشر المنيو",
};

const FIELD_LABELS: Record<string, string> = {
  name: "الاسم",
  label: "اسم الفرع",
  title: "عنوان العرض",
  description: "الوصف",
  badge: "الشارة",
  address: "العنوان",
  phone: "الهاتف",
  openingHours: "مواعيد العمل",
  basePrice: "السعر",
  oldPrice: "السعر قبل الخصم",
  total: "الإجمالي",
  salesUnit: "وحدة البيع",
  discount: "الخصم",
  available: "التوفر",
  featured: "منتج مميز",
  visible: "الظهور",
  active: "الحالة",
  status: "الحالة",
  sortOrder: "الترتيب",
  variantGroups: "الأحجام",
  extraGroups: "الإضافات",
  orderingWhatsapp: "رقم واتساب الطلبات",
  socialLinks: "روابط التواصل",
  workingHours: "مواعيد عمل الكافيه",
  email: "البريد الإلكتروني",
  role: "الصلاحية",
  roleName: "الدور الوظيفي",
  customRoleName: "الدور الوظيفي",
  permissions: "صلاحيات الأقسام",
  mustChangePassword: "تغيير كلمة المرور",
  validFrom: "تاريخ البداية",
  validTo: "تاريخ الانتهاء",
  reference: "رقم الطلب",
  businessName: "اسم النشاط",
  slogan: "الشعار التعريفي",
  logo: "الشعار",
  coverImage: "صورة مشاركة المنيو",
  primaryColor: "اللون الرئيسي",
  secondaryColor: "اللون المساعد",
  backgroundColor: "لون الخلفية",
  arabicFont: "الخط العربي",
  englishFont: "الخط الإنجليزي",
  cardStyle: "شكل البطاقات",
  layout: "طريقة العرض",
  showProductImages: "عرض صور المنتجات",
  showSmartBadges: "الشارات التلقائية للمنتجات",
  hero: "إعدادات الترويسة (Header)",
  footer: "إعدادات التذييل",
  landing: "إعدادات الصفحة الرئيسية",
  mapUrl: "رابط خرائط جوجل",
  deliverySettings: "إعدادات التوصيل",
  approvedForPublic: "العرض في المنيو العام",
  allowPublicReview: "موافقة العميل على النشر",
  mode: "وضع الاستيراد",
  categoriesCreated: "الأقسام المضافة",
  productsCreated: "المنتجات المضافة",
  productsUpdated: "المنتجات المحدّثة",
  productsSkipped: "المنتجات المتخطاة",
  version: "الإصدار",
  deletedAt: "حالة الحذف",
};

const HIDDEN_TECHNICAL_FIELDS = new Set(["categoryId", "tenantId", "userId", "_id", "__v", "tokenVersion"]);

const MONEY_FIELDS = new Set(["basePrice", "oldPrice", "total"]);
const DATE_FIELDS = new Set(["validFrom", "validTo", "deletedAt"]);

const SOCIAL_LABELS: Record<string, string> = {
  facebook: "فيسبوك",
  instagram: "إنستجرام",
  tiktok: "تيك توك",
  whatsapp: "واتساب",
};

const CARD_STYLE_LABELS: Record<string, string> = {
  soft: "ناعم",
  rounded: "دائري",
  minimal: "بسيط",
};

const STATUS_LABELS: Record<string, string> = {
  whatsapp_opened: "فُتح واتساب",
  confirmed: "تم تأكيده",
  cancelled: "ملغي",
  published: "منشور",
  draft: "مسودة",
};

const PERMISSION_SECTION_LABELS: Record<string, string> = {
  overview: "نظرة عامة",
  branding: "الهوية",
  categories: "الأقسام",
  products: "المنتجات",
  offers: "العروض",
  orders: "الطلبات",
  ordering_settings: "واتساب والتواصل",
  analytics: "التحليلات",
  feedback: "آراء العملاء",
  locations: "الفروع",
  qr: "رمز QR",
  staff: "الموظفون",
  audit_logs: "سجل النشاط",
};

const PERMISSION_LEVEL_LABELS: Record<string, string> = {
  none: "مخفي",
  view: "عرض فقط",
  edit: "عرض وتعديل",
};

function formatPermissionsValue(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, level]) => level === "view" || level === "edit")
    .map(([key, level]) => `${PERMISSION_SECTION_LABELS[key] || key}: ${PERMISSION_LEVEL_LABELS[String(level)] || level}`);
  return entries.length ? entries.join("، ") : "بدون صلاحيات";
}

function formatHeroValue(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const obj = value as Record<string, unknown>;
  const parts: string[] = [];
  if (obj.eyebrow && typeof obj.eyebrow === "object") {
    const e = localizedText(obj.eyebrow as Record<string, unknown>);
    if (e !== "—") parts.push(`النص الصغير: ${e}`);
  }
  if (obj.title && typeof obj.title === "object") {
    const t = localizedText(obj.title as Record<string, unknown>);
    if (t !== "—") parts.push(`العنوان: ${t}`);
  }
  if (obj.description && typeof obj.description === "object") {
    const d = localizedText(obj.description as Record<string, unknown>);
    if (d !== "—") parts.push(`الوصف: ${d}`);
  }
  if (typeof obj.logo === "string" && obj.logo.trim()) {
    parts.push("شعار ترويسة مخصص");
  }
  return parts.length ? parts.join(" · ") : "محدّث";
}

function formatFooterValue(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const obj = value as Record<string, unknown>;
  const parts: string[] = [];
  if (obj.tagline && typeof obj.tagline === "object") {
    const t = localizedText(obj.tagline as Record<string, unknown>);
    if (t !== "—") parts.push(`النص: ${t}`);
  }
  if (obj.note && typeof obj.note === "object") {
    const n = localizedText(obj.note as Record<string, unknown>);
    if (n !== "—") parts.push(`ملاحظة: ${n}`);
  }
  if (typeof obj.showLogo === "boolean") parts.push(obj.showLogo ? "مع الشعار" : "بدون شعار");
  if (typeof obj.showShareButton === "boolean") parts.push(obj.showShareButton ? "مع زر المشاركة" : "بدون مشاركة");
  return parts.length ? parts.join(" · ") : "محدّث";
}

function localizedText(value: Record<string, unknown>): string {
  const ar = typeof value.ar === "string" ? value.ar.trim() : "";
  const en = typeof value.en === "string" ? value.en.trim() : "";
  return ar || en || "—";
}

function formatOptionGroups(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return "بدون";
  const parts: string[] = [];
  for (const group of value) {
    if (!group || typeof group !== "object") continue;
    const choices = (group as Record<string, unknown>).choices;
    if (!Array.isArray(choices)) continue;
    for (const choice of choices) {
      if (!choice || typeof choice !== "object") continue;
      const c = choice as Record<string, unknown>;
      const nameObj = c.name && typeof c.name === "object" ? (c.name as Record<string, unknown>) : null;
      const label = nameObj ? localizedText(nameObj) : "";
      const delta = typeof c.priceDelta === "number" && c.priceDelta > 0 ? ` (+${c.priceDelta} ج.م)` : "";
      if (label && label !== "—") parts.push(`${label}${delta}`);
    }
  }
  return parts.length ? parts.join("، ") : "بدون";
}

function formatDiscount(value: unknown): string {
  if (!value || typeof value !== "object") return "بدون خصم";
  const d = value as Record<string, unknown>;
  const type = String(d.type || "none");
  const amount = Number(d.value || 0);
  if (type === "none" || amount <= 0) return "بدون خصم";
  if (type === "percentage") return `${amount}%`;
  return `${amount} ج.م`;
}

function formatSocialLinks(value: unknown): string {
  if (!value || typeof value !== "object") return "غير مضاف";
  const obj = value as Record<string, unknown>;
  const activePlatforms = Object.entries(SOCIAL_LABELS)
    .filter(([key]) => typeof obj[key] === "string" && String(obj[key]).trim().length > 0)
    .map(([, label]) => label);
  return activePlatforms.length ? activePlatforms.join("، ") : "بدون روابط";
}

function formatWorkingHoursValue(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const obj = value as Record<string, unknown>;
  if (obj.enabled === false) return "غير مفعّلة (مفتوح دائمًا)";
  const open = typeof obj.openTime === "string" ? obj.openTime : "";
  const close = typeof obj.closeTime === "string" ? obj.closeTime : "";
  const daysCount = Array.isArray(obj.days) ? obj.days.length : 0;
  return `مفعّلة (${open} – ${close}، ${daysCount} أيام)`;
}

export function formatAuditFieldLabel(key: string): string {
  return FIELD_LABELS[key] || key;
}

export function formatAuditValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";

  if (key === "deletedAt") {
    return value ? "محذوف" : "موجود";
  }
  if (key === "discount") return formatDiscount(value);
  if (key === "variantGroups" || key === "extraGroups") return formatOptionGroups(value);
  if (key === "socialLinks") return formatSocialLinks(value);
  if (key === "workingHours") return formatWorkingHoursValue(value);
  if (key === "permissions") return formatPermissionsValue(value);
  if (key === "hero") return formatHeroValue(value);
  if (key === "footer") return formatFooterValue(value);

  if (typeof value === "boolean") {
    if (key === "available") return value ? "متوفر" : "غير متوفر";
    if (key === "visible") return value ? "ظاهر" : "مخفي";
    if (key === "active") return value ? "نشط" : "معطّل";
    if (key === "featured") return value ? "مميز" : "عادي";
    if (key === "mustChangePassword") return value ? "مطلوب عند الدخول" : "مكتمل";
    return value ? "نعم" : "لا";
  }

  if (typeof value === "number") {
    if (MONEY_FIELDS.has(key)) return `${value} ج.م`;
    return String(value);
  }

  if (typeof value === "string") {
    if (value === "[image-data]" || value.startsWith("data:image/")) return "صورة مرفوعة";
    if (value === "[truncated]") return "محدّث";
    if (key === "salesUnit") return value === "kg" ? "بالكيلو" : "بالقطعة";
    if (key === "mode") return value === "upsert" ? "إضافة وتحديث الموجود" : value === "append" ? "إضافة الجديد فقط" : value;
    if (key === "role") return value === "super-admin" ? "المشرف العام" : value === "owner" ? "المدير" : value === "editor" ? "محرر" : value;
    if (key === "status") return STATUS_LABELS[value] || value;
    if (key === "cardStyle") return CARD_STYLE_LABELS[value] || value;
    if (key === "layout") return value === "list" ? "قائمة" : "بطاقات شبكية";
    if (DATE_FIELDS.has(key)) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
      }
    }
    return value;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return "بدون";
    const items = value
      .map((entry) => {
        if (entry && typeof entry === "object") {
          const obj = entry as Record<string, unknown>;
          if ("ar" in obj || "en" in obj) return localizedText(obj);
          if (obj.name && typeof obj.name === "object") return localizedText(obj.name as Record<string, unknown>);
        }
        return typeof entry === "string" || typeof entry === "number" ? String(entry) : "";
      })
      .filter(Boolean);
    return items.length ? items.join("، ") : `${value.length} عناصر`;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if ("ar" in obj || "en" in obj) return localizedText(obj);
    return "تم التحديث";
  }

  return String(value);
}

export function formatAuditSummary(entry: AuditLogEntry): string {
  const raw = (entry.summary || "").trim();
  const entityName = ENTITY_SINGULAR[entry.entity] || "العنصر";

  if (!raw) {
    if (entry.isLegacy) return "عملية مسجلة قبل تفعيل التفاصيل.";
    return `${entityName}`;
  }

  // If already Arabic, return as-is
  if (/[\u0600-\u06FF]/.test(raw) && !/^(Created|Updated|Deleted|Restored|Duplicated|Enabled|Disabled|Reset|Changed|Published)/i.test(raw)) {
    return raw;
  }

  const colonMatch = raw.match(/^(Created|Updated|Deleted|Restored|Duplicated)\s+[\w\s]+?:\s*(.+)$/i);
  if (colonMatch) {
    const verb = colonMatch[1].toLowerCase();
    const target = colonMatch[2].trim();
    const arabicVerb: Record<string, string> = {
      created: "إضافة",
      updated: "تعديل",
      deleted: "حذف",
      restored: "استعادة",
      duplicated: "نسخ",
    };
    return `${arabicVerb[verb] || "تحديث"} ${entityName} «${target}»`;
  }

  const staffAccountWithRoleMatch = raw.match(/^Created\s+editor account\s+([^\s]+)\s+with role\s+(.+)$/i);
  if (staffAccountWithRoleMatch) {
    return `إضافة حساب موظف (${staffAccountWithRoleMatch[1].trim()}) بدور «${staffAccountWithRoleMatch[2].trim()}»`;
  }

  const staffRoleUpdateMatch = raw.match(/^Updated role for\s+([^\s]+)\s+to\s+(.+)$/i);
  if (staffRoleUpdateMatch) {
    return `تغيير دور الموظف (${staffRoleUpdateMatch[1].trim()}) إلى «${staffRoleUpdateMatch[2].trim()}»`;
  }

  const staffAccountMatch = raw.match(/^(Created|Enabled|Disabled)\s+editor account\s+(.+)$/i);
  if (staffAccountMatch) {
    const verb = staffAccountMatch[1].toLowerCase();
    const who = staffAccountMatch[2].trim();
    if (verb === "created") return `إضافة حساب محرر جديد (${who})`;
    if (verb === "enabled") return `تفعيل حساب المحرر (${who})`;
    return `تعطيل حساب المحرر (${who})`;
  }

  const resetMatch = raw.match(/^Reset password for\s+(.+)$/i);
  if (resetMatch) return `إعادة تعيين كلمة المرور للحساب (${resetMatch[1].trim()})`;

  if (/^Changed own password/i.test(raw) || entry.action === "password_change") {
    return "تغيير كلمة المرور الخاصة بالحساب";
  }

  if (/^Updated branding/i.test(raw)) return "تحديث إعدادات الهوية والتصميم";
  if (/^Updated working hours/i.test(raw)) return "تحديث مواعيد عمل التوصيل";
  if (/^Updated delivery settings/i.test(raw)) return "تحديث إعدادات رسوم التوصيل";
  if (/^Updated ordering/i.test(raw) || entry.entity === "ordering_settings") {
    return "تحديث إعدادات واتساب وروابط التواصل";
  }
  if (/^Approved guest review for public menu/i.test(raw)) {
    return "اعتماد تقييم عميل للعرض في المنيو العام";
  }
  if (/^Hid guest review from public menu/i.test(raw)) {
    return "إخفاء تقييم عميل من المنيو العام";
  }
  const bulkImportMatch = raw.match(
    /^Bulk menu import\s*\((append|upsert)\):\s*\+?(\d+)\s*categories,\s*\+?(\d+)\s*products,\s*~?(\d+)\s*updated,\s*(\d+)\s*skipped/i,
  );
  if (bulkImportMatch) {
    const modeLabel = bulkImportMatch[1].toLowerCase() === "upsert" ? "إضافة وتحديث" : "إضافة الجديد فقط";
    return `استيراد جماعي للمنيو (${modeLabel}): +${bulkImportMatch[2]} أقسام، +${bulkImportMatch[3]} منتجات، ${bulkImportMatch[4]} محدّث، ${bulkImportMatch[5]} متخطى`;
  }
  if (/^Published/i.test(raw) || entry.action === "publish") {
    return "نشر التعديلات الجديدة على المنيو العام";
  }

  const orderStatusMatch = raw.match(/order\s+#?([A-Z0-9-]+).*?(confirmed|cancelled|whatsapp_opened)/i);
  if (orderStatusMatch) {
    return `تغيير حالة الطلب #${orderStatusMatch[1]} إلى «${STATUS_LABELS[orderStatusMatch[2].toLowerCase()] || orderStatusMatch[2]}»`;
  }

  const offerToggleMatch = raw.match(/^(Enabled|Disabled)\s+offer:?\s*(.+)$/i);
  if (offerToggleMatch) {
    return `${offerToggleMatch[1].toLowerCase() === "enabled" ? "تفعيل" : "تعطيل"} العرض «${offerToggleMatch[2].trim()}»`;
  }

  return raw;
}

export type AuditChangeRow = {
  key: string;
  label: string;
  before: string | null;
  after: string | null;
};

export function buildAuditChangeRows(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): AuditChangeRow[] {
  const keys = Array.from(
    new Set([
      ...(before ? Object.keys(before) : []),
      ...(after ? Object.keys(after) : []),
    ]),
  ).filter((key) => !HIDDEN_TECHNICAL_FIELDS.has(key));

  const rows: AuditChangeRow[] = [];
  for (const key of keys) {
    const hasBefore = Boolean(before && key in before && before[key] !== undefined);
    const hasAfter = Boolean(after && key in after && after[key] !== undefined);
    if (!hasBefore && !hasAfter) continue;

    const beforeText = hasBefore ? formatAuditValue(key, before![key]) : null;
    const afterText = hasAfter ? formatAuditValue(key, after![key]) : null;

    // Skip unchanged or empty-to-empty noise
    if (beforeText !== null && afterText !== null && beforeText === afterText) continue;
    if ((beforeText === null || beforeText === "—") && (afterText === null || afterText === "—")) continue;

    rows.push({
      key,
      label: formatAuditFieldLabel(key),
      before: beforeText,
      after: afterText,
    });
  }

  return rows;
}
