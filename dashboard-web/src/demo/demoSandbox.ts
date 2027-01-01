import { formatUtcDate } from "../dateRange";
import { DEFAULT_EDITOR_PERMISSIONS, FULL_ADMIN_PERMISSIONS } from "../permissions";
import type {
  AnalyticsData,
  AuditLogEntry,
  CustomRole,
  DashboardOffer,
  FeedbackData,
  LocalizedText,
  PermissionsMap,
  ResourceItem,
  StaffUser,
  User,
} from "../types";

const DEMO_STORAGE_KEY = "waleed-dashboard-demo-v1";

type DemoOrder = {
  _id: string;
  reference: string;
  createdAt: string;
  status: "whatsapp_opened" | "confirmed" | "cancelled";
  total: number;
  deliveryFee?: number;
  orderNote?: string;
  customer?: {
    orderType: "delivery" | "pickup";
    name: string;
    phone: string;
    address: string;
  };
  items: Array<{
    name?: LocalizedText;
    quantity: number;
    salesUnit?: "piece" | "kg";
    note?: string;
    regularLineTotal?: number;
    discountAmount?: number;
    lineTotal: number;
    offerTitle?: LocalizedText;
    choices?: Array<{ groupName: LocalizedText; choiceName: LocalizedText; priceDelta: number }>;
  }>;
};

type DemoBranding = {
  businessName: LocalizedText;
  slogan: LocalizedText;
  logo: string;
  coverImage?: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  arabicFont: string;
  englishFont: string;
  cardStyle: "soft" | "rounded" | "minimal";
  layout: "grid" | "list";
  showProductImages: boolean;
  showSmartBadges: boolean;
  hero: {
    eyebrow: LocalizedText;
    title: LocalizedText;
    description: LocalizedText;
    logo: string;
  };
  footer: {
    tagline: LocalizedText;
    note: LocalizedText;
    showLogo: boolean;
    showShareButton: boolean;
  };
};

type DemoFeedbackEntry = {
  _id: string;
  rating: "better" | "same" | "worse";
  comment: string;
  contactName: string;
  contactPhone: string;
  locale: "ar" | "en";
  allowPublicReview?: boolean;
  approvedForPublic?: boolean;
  createdAt: string;
};

type DemoState = {
  seq: number;
  user: User;
  publication: { status: "published" | "draft"; version: number; publishedAt: string };
  branding: DemoBranding;
  categories: ResourceItem[];
  products: ResourceItem[];
  locations: ResourceItem[];
  offers: DashboardOffer[];
  orders: DemoOrder[];
  orderingSettings: {
    orderingWhatsapp: string;
    socialLinks: { facebook: string; instagram: string; tiktok: string; whatsapp: string };
    workingHours: {
      enabled: boolean;
      timezone: string;
      openTime: string;
      closeTime: string;
      days: number[];
      bannerTitle?: LocalizedText;
      bannerMessage?: LocalizedText;
      cartMessage?: LocalizedText;
    };
  };
  roles: CustomRole[];
  staff: StaffUser[];
  dailySeries: AnalyticsData["dailySeries"];
  feedback: DemoFeedbackEntry[];
  auditLogs: AuditLogEntry[];
};

let demoFlagMemory = false;
let demoState: DemoState | null = null;

function hasSessionStorage(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
  } catch {
    return false;
  }
}

export function isDemoMode(): boolean {
  if (demoFlagMemory) return true;
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      demoFlagMemory = true;
      if (hasSessionStorage()) {
        window.sessionStorage.setItem(DEMO_STORAGE_KEY, "1");
      }
      return true;
    }
    if (hasSessionStorage()) {
      return window.sessionStorage.getItem(DEMO_STORAGE_KEY) === "1";
    }
  } catch {
    return demoFlagMemory;
  }
  return false;
}

export function enterDemoMode(): void {
  demoFlagMemory = true;
  if (hasSessionStorage()) {
    try {
      window.sessionStorage.setItem(DEMO_STORAGE_KEY, "1");
    } catch {
      /* Ignore storage quota issues. */
    }
  }
  if (!demoState) {
    demoState = createInitialDemoState();
  }
}

export function resetDemoData(): void {
  demoState = createInitialDemoState();
}

export function exitDemoMode(): void {
  demoFlagMemory = false;
  demoState = null;
  if (hasSessionStorage()) {
    try {
      window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      /* Ignore storage issues. */
    }
  }
  if (typeof window !== "undefined") {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("demo")) {
        url.searchParams.delete("demo");
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      /* Ignore history errors. */
    }
  }
}

function defaultBrandingData(): DemoBranding {
  return {
    businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
    slogan: { ar: "حليها علينا", en: "Leave the sweetness to us" },
    logo: "/logo.png",
    coverImage: "",
    primaryColor: "#186462",
    secondaryColor: "#cd914d",
    backgroundColor: "#fbf7ef",
    arabicFont: "Cairo",
    englishFont: "Inter",
    cardStyle: "soft",
    layout: "grid",
    showProductImages: true,
    showSmartBadges: true,
    hero: {
      eyebrow: { ar: "حلو كل يوم", en: "A sweeter everyday" },
      title: { ar: "اختار حلو يومك", en: "Choose today’s treat" },
      description: {
        ar: "حلويات ومخبوزات ومشروبات مختارة لتسعد كل لحظة.",
        en: "Desserts, bakes and drinks selected for every happy moment.",
      },
      logo: "",
    },
    footer: {
      tagline: { ar: "حلويات ومخبوزات طازجة يومياً", en: "Fresh sweets & pastries crafted daily" },
      note: { ar: "وضع عرض تجريبي تفاعلي للوحة التحكم", en: "Interactive demo sandbox mode" },
      showLogo: true,
      showShareButton: true,
    },
  };
}

function isoDaysAgo(days: number, hourOffset = 12): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days, hourOffset, 30, 0));
  return d.toISOString();
}

function createInitialDemoState(): DemoState {
  const now = new Date();
  const cat1 = "demo-cat-1";
  const cat2 = "demo-cat-2";
  const cat3 = "demo-cat-3";
  const cat4 = "demo-cat-4";
  const cat5 = "demo-cat-5";

  const categories: ResourceItem[] = [
    { _id: cat1, name: { ar: "حلويات شرقية", en: "Oriental Sweets" }, description: { ar: "أطباق شرقية طازجة بالسمن البلدي", en: "Fresh oriental classics" }, visible: true, sortOrder: 0 },
    { _id: cat2, name: { ar: "التورت والكيك", en: "Cakes" }, description: { ar: "تورت المناسبات الخاصة", en: "Celebration cakes" }, visible: true, sortOrder: 1 },
    { _id: cat3, name: { ar: "المخبوزات والفطائر", en: "Bakery & Pastries" }, description: { ar: "مخبوزات طازجة من الفرن", en: "Freshly baked pastries" }, visible: true, sortOrder: 2 },
    { _id: cat4, name: { ar: "الديزرت", en: "Desserts" }, description: { ar: "حلويات غربية وكاسات", en: "Modern desserts & cups" }, visible: true, sortOrder: 3 },
    { _id: cat5, name: { ar: "المشروبات", en: "Drinks" }, description: { ar: "قهوة مختصة وعصائر", en: "Specialty coffee & drinks" }, visible: true, sortOrder: 4 },
  ];

  const products: ResourceItem[] = [
    {
      _id: "demo-prod-1",
      categoryId: cat1,
      name: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" },
      description: { ar: "بقلاوة مقرمشة محشوة بالفستق والبندق", en: "Crispy baklava filled with pistachio & hazelnut" },
      image: "",
      salesUnit: "kg",
      basePrice: 340,
      oldPrice: 400,
      discount: { type: "percentage", value: 15 },
      available: true,
      featured: true,
      variantGroups: [],
      extraGroups: [{ name: { ar: "إضافات", en: "Extras" }, type: "multi", required: false, choices: [{ name: { ar: "علبة هدايا فاخرة", en: "Gift box" }, priceDelta: 25 }] }],
      sortOrder: 0,
    },
    {
      _id: "demo-prod-2",
      categoryId: cat1,
      name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
      description: { ar: "طبقات كنافة ذهبية بالكريمة وقطع المانجو الطازجة", en: "Golden kunafa with fresh mango & cream" },
      image: "",
      salesUnit: "kg",
      basePrice: 280,
      available: true,
      featured: true,
      variantGroups: [
        {
          name: { ar: "الحجم", en: "Size" },
          type: "single",
          required: true,
          choices: [
            { name: { ar: "نصف كيلو", en: "0.5 kg" }, priceDelta: 0 },
            { name: { ar: "كيلو كامل", en: "1 kg" }, priceDelta: 250 },
          ],
        },
      ],
      extraGroups: [{ name: { ar: "إضافات", en: "Extras" }, type: "multi", required: false, choices: [{ name: { ar: "صوص مانجو إضافي", en: "Extra mango sauce" }, priceDelta: 20 }] }],
      sortOrder: 1,
    },
    {
      _id: "demo-prod-3",
      categoryId: cat2,
      name: { ar: "تورتة شوكولاتة بلجيكية", en: "Belgian Chocolate Cake" },
      description: { ar: "سبونج شوكولاتة غني بجناش الشوكولاتة الداكنة", en: "Rich chocolate sponge with dark ganache" },
      image: "",
      salesUnit: "piece",
      basePrice: 450,
      oldPrice: 500,
      discount: { type: "fixed", value: 50 },
      available: true,
      featured: true,
      variantGroups: [
        {
          name: { ar: "المقاس", en: "Size" },
          type: "single",
          required: true,
          choices: [
            { name: { ar: "وسط (6-8 أفراد)", en: "Medium" }, priceDelta: 0 },
            { name: { ar: "كبير (10-12 فرد)", en: "Large" }, priceDelta: 150 },
          ],
        },
      ],
      extraGroups: [{ name: { ar: "إضافات", en: "Extras" }, type: "multi", required: false, choices: [{ name: { ar: "كتابة اسم على التورتة", en: "Custom name" }, priceDelta: 15 }] }],
      sortOrder: 0,
    },
    {
      _id: "demo-prod-4",
      categoryId: cat3,
      name: { ar: "كرواسون زبدة فرنسي", en: "French Butter Croissant" },
      description: { ar: "مورّق وهش مخبوز يوميًا", en: "Flaky butter croissant baked daily" },
      image: "",
      salesUnit: "piece",
      basePrice: 48,
      available: true,
      featured: false,
      variantGroups: [],
      extraGroups: [{ name: { ar: "إضافات", en: "Extras" }, type: "multi", required: false, choices: [{ name: { ar: "نوتيلا", en: "Nutella" }, priceDelta: 15 }] }],
      sortOrder: 0,
    },
    {
      _id: "demo-prod-5",
      categoryId: cat4,
      name: { ar: "تشيز كيك لوتس", en: "Lotus Cheesecake" },
      description: { ar: "تشيز كيك كريمي بصوص بسكويت اللوتس", en: "Creamy cheesecake topped with Lotus spread" },
      image: "",
      salesUnit: "piece",
      basePrice: 85,
      available: true,
      featured: true,
      variantGroups: [],
      extraGroups: [],
      sortOrder: 0,
    },
    {
      _id: "demo-prod-6",
      categoryId: cat5,
      name: { ar: "آيس لاتيه كراميل", en: "Iced Caramel Latte" },
      description: { ar: "إسبريسو مع حليب بارد وصوص كراميل", en: "Espresso with cold milk & caramel" },
      image: "",
      salesUnit: "piece",
      basePrice: 75,
      available: false,
      featured: false,
      variantGroups: [],
      extraGroups: [],
      sortOrder: 0,
    },
  ];

  const locations: ResourceItem[] = [
    {
      _id: "demo-loc-1",
      label: { ar: "الفرع الرئيسي — المنزلة", en: "Main Branch — El-Manzala" },
      address: { ar: "الطريق الزراعي بجوار كوبري العزيزة", en: "Agricultural Road, beside Al-Aziza Bridge" },
      phone: "01280001553",
      openingHours: { ar: "يومياً من 9 ص إلى 12 م", en: "Daily 9 AM – 12 AM" },
      visible: true,
      sortOrder: 0,
    },
    {
      _id: "demo-loc-2",
      label: { ar: "فرع مجلس المدينة", en: "City Council Branch" },
      address: { ar: "المنزلة — بجوار مجلس المدينة", en: "El-Manzala, beside City Council" },
      phone: "01210002680",
      openingHours: { ar: "يومياً من 9 ص إلى 12 م", en: "Daily 9 AM – 12 AM" },
      visible: true,
      sortOrder: 1,
    },
  ];

  const offers: DashboardOffer[] = [
    {
      _id: "demo-offer-1",
      title: { ar: "بوكس السعادة العائلي", en: "Family Happiness Box" },
      description: { ar: "نصف كيلو بقلاوة مشكلة + 2 تشيز كيك لوتس بخصم خاص", en: "0.5 kg Baklava + 2 Lotus Cheesecakes" },
      badge: { ar: "وفر 15%", en: "Save 15%" },
      image: "",
      discount: { type: "percentage", value: 15 },
      validFrom: null,
      validTo: null,
      active: true,
      sortOrder: 0,
      status: "active",
      regularTotal: 340,
      discountAmount: 51,
      offerTotal: 289,
      items: [
        {
          productId: "demo-prod-1",
          productName: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" },
          salesUnit: "kg",
          available: true,
          quantity: 0.5,
          choices: [],
          choiceLabels: [],
          note: "",
          unitPrice: 340,
          regularLineTotal: 170,
          discountAmount: 25.5,
          lineTotal: 144.5,
        },
        {
          productId: "demo-prod-5",
          productName: { ar: "تشيز كيك لوتس", en: "Lotus Cheesecake" },
          salesUnit: "piece",
          available: true,
          quantity: 2,
          choices: [],
          choiceLabels: [],
          note: "",
          unitPrice: 85,
          regularLineTotal: 170,
          discountAmount: 25.5,
          lineTotal: 144.5,
        },
      ],
    },
  ];

  const orders: DemoOrder[] = [
    {
      _id: "demo-ord-1",
      reference: "ORD-20261205-104",
      createdAt: isoDaysAgo(0, 14),
      status: "whatsapp_opened",
      total: 450,
      deliveryFee: 25,
      orderNote: "تغليف هدية مع كارت تهنئة",
      customer: {
        orderType: "delivery",
        name: "أحمد محمود",
        phone: "01012345678",
        address: "شارع الجيش عمارة 14 الدور الثالث",
      },
      items: [
        {
          name: { ar: "تورتة شوكولاتة بلجيكية", en: "Belgian Chocolate Cake" },
          quantity: 1,
          salesUnit: "piece",
          lineTotal: 450,
          note: "توصيل الساعة 6 مساءً",
          choices: [{ groupName: { ar: "المقاس", en: "Size" }, choiceName: { ar: "وسط (6-8 أفراد)", en: "Medium" }, priceDelta: 0 }],
        },
      ],
    },
    {
      _id: "demo-ord-2",
      reference: "ORD-20261205-103",
      createdAt: isoDaysAgo(0, 11),
      status: "whatsapp_opened",
      total: 289,
      customer: {
        orderType: "pickup",
        name: "سارة خالد",
        phone: "01198765432",
        address: "",
      },
      items: [
        {
          name: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" },
          quantity: 0.5,
          salesUnit: "kg",
          regularLineTotal: 170,
          discountAmount: 25.5,
          lineTotal: 144.5,
          offerTitle: { ar: "بوكس السعادة العائلي", en: "Family Happiness Box" },
        },
        {
          name: { ar: "تشيز كيك لوتس", en: "Lotus Cheesecake" },
          quantity: 2,
          salesUnit: "piece",
          regularLineTotal: 170,
          discountAmount: 25.5,
          lineTotal: 144.5,
          offerTitle: { ar: "بوكس السعادة العائلي", en: "Family Happiness Box" },
        },
      ],
    },
    {
      _id: "demo-ord-3",
      reference: "ORD-20261204-098",
      createdAt: isoDaysAgo(1, 18),
      status: "confirmed",
      total: 340,
      customer: {
        orderType: "delivery",
        name: "كريم حسن",
        phone: "01255443322",
        address: "ميدان الساعة بجوار البنك الأهلي",
      },
      items: [
        { name: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" }, quantity: 1, salesUnit: "kg", lineTotal: 340 },
      ],
    },
    {
      _id: "demo-ord-4",
      reference: "ORD-20261203-091",
      createdAt: isoDaysAgo(2, 16),
      status: "cancelled",
      total: 96,
      customer: {
        orderType: "pickup",
        name: "ندى إبراهيم",
        phone: "01566778899",
        address: "",
      },
      items: [
        { name: { ar: "كرواسون زبدة فرنسي", en: "French Butter Croissant" }, quantity: 2, salesUnit: "piece", lineTotal: 96 },
      ],
    },
  ];

  const cashierPerms: PermissionsMap = {
    overview: "view",
    branding: "none",
    categories: "none",
    products: "view",
    offers: "view",
    orders: "edit",
    ordering_settings: "none",
    analytics: "none",
    feedback: "none",
    locations: "none",
    qr: "view",
    staff: "none",
    audit_logs: "none",
  };
  const catalogPerms: PermissionsMap = {
    overview: "edit",
    branding: "none",
    categories: "edit",
    products: "edit",
    offers: "edit",
    orders: "none",
    ordering_settings: "none",
    analytics: "view",
    feedback: "none",
    locations: "edit",
    qr: "view",
    staff: "none",
    audit_logs: "none",
  };

  const roles: CustomRole[] = [
    {
      _id: "demo-role-cashier",
      name: "كاشير الطلبات",
      description: "تأكيد طلبات واتساب والاطلاع على المنتجات",
      permissions: cashierPerms,
      assignedCount: 1,
      createdAt: isoDaysAgo(12),
      updatedAt: isoDaysAgo(4),
    },
    {
      _id: "demo-role-catalog",
      name: "مسؤول المنيو والعروض",
      description: "إدارة الأقسام والمنتجات والعروض والفروع",
      permissions: catalogPerms,
      assignedCount: 1,
      createdAt: isoDaysAgo(10),
      updatedAt: isoDaysAgo(2),
    },
  ];

  const staff: StaffUser[] = [
    {
      _id: "demo-super-admin",
      name: "زائر تجريبي (Demo)",
      email: "demo@waleed-menu.app",
      role: "super-admin",
      customRoleId: null,
      customRoleName: "",
      active: true,
      mustChangePassword: false,
      createdAt: isoDaysAgo(30),
      disabledAt: null,
    },
    {
      _id: "demo-staff-1",
      name: "أحمد الكاشير",
      email: "cashier@waleed-menu.demo",
      role: "editor",
      customRoleId: "demo-role-cashier",
      customRoleName: "كاشير الطلبات",
      active: true,
      mustChangePassword: false,
      createdAt: isoDaysAgo(12),
      disabledAt: null,
    },
    {
      _id: "demo-staff-2",
      name: "سارة محمود",
      email: "sara@waleed-menu.demo",
      role: "editor",
      customRoleId: "demo-role-catalog",
      customRoleName: "مسؤول المنيو والعروض",
      active: true,
      mustChangePassword: false,
      createdAt: isoDaysAgo(9),
      disabledAt: null,
    },
  ];

  const dailySeries: AnalyticsData["dailySeries"] = Array.from({ length: 30 }, (_, idx) => {
    const daysBack = 29 - idx;
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack));
    const wave = (idx % 7) + 1;
    const menuViews = 42 + wave * 9 + (idx % 3) * 6;
    const productViews = Math.round(menuViews * 0.68);
    const addToCart = Math.round(productViews * 0.36);
    const checkoutClicks = Math.max(2, Math.round(addToCart * 0.45));
    return {
      date: formatUtcDate(d),
      menuViews,
      productViews,
      addToCart,
      checkoutClicks,
    };
  });

  const feedback: DemoFeedbackEntry[] = [
    {
      _id: "demo-fb-1",
      rating: "better",
      comment: "المنيو سريع جدًا وواضح خصوصًا اختيار الكميات بالكيلو!",
      contactName: "كريم حسن",
      contactPhone: "01012345678",
      allowPublicReview: false,
      locale: "ar",
      createdAt: isoDaysAgo(0, 10),
    },
    {
      _id: "demo-fb-2",
      rating: "better",
      comment: "صور المنتجات واضحة والطلب عبر واتساب ممتاز.",
      contactName: "",
      contactPhone: "",
      allowPublicReview: true,
      locale: "ar",
      createdAt: isoDaysAgo(1, 15),
    },
    {
      _id: "demo-fb-3",
      rating: "same",
      comment: "تجربة جيدة، أتمنى إضافة المزيد من عروض التورت.",
      contactName: "نور محمد",
      contactPhone: "",
      allowPublicReview: false,
      locale: "ar",
      createdAt: isoDaysAgo(3, 19),
    },
    {
      _id: "demo-fb-4",
      rating: "better",
      comment: "",
      contactName: "",
      contactPhone: "",
      allowPublicReview: false,
      locale: "ar",
      createdAt: isoDaysAgo(5, 12),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      _id: "demo-audit-1",
      createdAt: isoDaysAgo(1, 18),
      actor: { userId: "demo-staff-1", name: "أحمد الكاشير", email: "cashier@waleed-menu.demo", role: "editor", roleName: "كاشير الطلبات" },
      action: "status_change",
      entity: "order",
      entityId: "demo-ord-3",
      summary: "Order ORD-20261204-098 status changed from whatsapp_opened to confirmed",
      before: { status: "whatsapp_opened" },
      after: { status: "confirmed" },
      isLegacy: false,
    },
    {
      _id: "demo-audit-2",
      createdAt: isoDaysAgo(2, 14),
      actor: { userId: "demo-staff-2", name: "سارة محمود", email: "sara@waleed-menu.demo", role: "editor", roleName: "مسؤول المنيو والعروض" },
      action: "update",
      entity: "product",
      entityId: "demo-prod-1",
      summary: "Updated product: بقلاوة مشكلة بالمكسرات",
      before: { basePrice: 360 },
      after: { basePrice: 340 },
      isLegacy: false,
    },
    {
      _id: "demo-audit-3",
      createdAt: isoDaysAgo(4, 11),
      actor: { userId: "demo-super-admin", name: "زائر تجريبي (Demo)", email: "demo@waleed-menu.app", role: "super-admin", roleName: "" },
      action: "create",
      entity: "role",
      entityId: "demo-role-cashier",
      summary: "Created role: كاشير الطلبات",
      before: null,
      after: { name: "كاشير الطلبات", permissions: cashierPerms },
      isLegacy: false,
    },
  ];

  return {
    seq: 100,
    user: {
      _id: "demo-super-admin",
      name: "زائر تجريبي (Demo)",
      email: "demo@waleed-menu.app",
      role: "super-admin",
      isSuperAdmin: true,
      customRoleId: null,
      customRoleName: "",
      permissions: FULL_ADMIN_PERMISSIONS,
      mustChangePassword: false,
    },
    publication: {
      status: "published",
      version: 12,
      publishedAt: isoDaysAgo(1, 20),
    },
    branding: defaultBrandingData(),
    categories,
    products,
    locations,
    offers,
    orders,
    orderingSettings: {
      orderingWhatsapp: "201280001553",
      socialLinks: {
        facebook: "https://www.facebook.com/WaleedELtantawySweet",
        instagram: "https://instagram.com/",
        tiktok: "",
        whatsapp: "https://wa.me/201280001553",
      },
      workingHours: {
        enabled: true,
        timezone: "Africa/Cairo",
        openTime: "09:00",
        closeTime: "23:00",
        days: [0, 1, 2, 3, 4, 5, 6],
        bannerTitle: { ar: "", en: "" },
        bannerMessage: { ar: "", en: "" },
        cartMessage: { ar: "", en: "" },
      },
    },
    roles,
    staff,
    dailySeries,
    feedback,
    auditLogs,
  };
}

function getState(): DemoState {
  if (!demoState) {
    demoState = createInitialDemoState();
  }
  return demoState;
}

function nextId(prefix: string, state: DemoState): string {
  state.seq += 1;
  return `${prefix}-${state.seq}`;
}

function pushDemoAudit(
  state: DemoState,
  action: string,
  entity: string,
  summary: string,
  before: Record<string, unknown> | null = null,
  after: Record<string, unknown> | null = null,
  entityId: string | null = null,
) {
  state.auditLogs.unshift({
    _id: nextId("demo-audit", state),
    createdAt: new Date().toISOString(),
    actor: {
      userId: state.user._id || "demo-super-admin",
      name: state.user.name,
      email: state.user.email,
      role: state.user.role,
      roleName: state.user.customRoleName || "",
    },
    action,
    entity,
    entityId,
    summary,
    before,
    after,
    isLegacy: false,
  });
}

function parseBody(options?: RequestInit): Record<string, any> {
  if (!options?.body || typeof options.body !== "string") return {};
  try {
    return JSON.parse(options.body) as Record<string, any>;
  } catch {
    return {};
  }
}

function buildOfferResponse(state: DemoState, raw: Record<string, any>, existingId?: string): DashboardOffer {
  const productsById = new Map(state.products.map((p) => [p._id, p]));
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  if (rawItems.length === 0 && typeof raw.customPrice === "number" && raw.customPrice > 0) {
    const customPrice = Number(raw.customPrice.toFixed(2));
    const originalPrice =
      typeof raw.originalPrice === "number" && raw.originalPrice > customPrice
        ? Number(raw.originalPrice.toFixed(2))
        : null;
    const regTotal = originalPrice ?? customPrice;
    return {
      _id: existingId || nextId("demo-offer", state),
      title: raw.title || { ar: "عرض تجريبي", en: "Demo Offer" },
      description: raw.description || { ar: "", en: "" },
      badge: raw.badge || { ar: "", en: "" },
      image: raw.image || "",
      discount: { type: "none", value: 0 },
      customPrice,
      originalPrice,
      validFrom: raw.validFrom ?? null,
      validTo: raw.validTo ?? null,
      active: raw.active !== false,
      sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : state.offers.length,
      status: raw.active === false ? "disabled" : "active",
      regularTotal: regTotal,
      discountAmount: Number(Math.max(0, regTotal - customPrice).toFixed(2)),
      offerTotal: customPrice,
      items: [],
    };
  }

  let regularTotal = 0;
  const items = rawItems.map((it: any) => {
    const product = productsById.get(it.productId);
    const unitPrice = Number(product?.basePrice ?? 0);
    const qty = Number(it.quantity) || 1;
    const lineRegular = Number((unitPrice * qty).toFixed(2));
    regularTotal += lineRegular;
    return {
      productId: it.productId,
      productName: product?.name || { ar: "منتج", en: "Product" },
      salesUnit: product?.salesUnit === "kg" ? "kg" as const : "piece" as const,
      quantity: qty,
      choices: Array.isArray(it.choices) ? it.choices : [],
      choiceLabels: [],
      note: String(it.note || ""),
      available: product?.available !== false,
      unitPrice,
      regularLineTotal: lineRegular,
      discountAmount: 0,
      lineTotal: lineRegular,
    };
  });
  regularTotal = Number(regularTotal.toFixed(2));
  const discountType = raw.discount?.type === "percentage" || raw.discount?.type === "fixed" ? raw.discount.type : "none";
  const discountVal = Number(raw.discount?.value ?? 0);
  const discountAmount = discountType === "percentage"
    ? Number(((regularTotal * Math.min(100, discountVal)) / 100).toFixed(2))
    : discountType === "fixed"
      ? Number(Math.min(regularTotal, discountVal).toFixed(2))
      : 0;
  const offerTotal = Number(Math.max(0, regularTotal - discountAmount).toFixed(2));

  return {
    _id: existingId || nextId("demo-offer", state),
    title: raw.title || { ar: "عرض تجريبي", en: "Demo Offer" },
    description: raw.description || { ar: "", en: "" },
    badge: raw.badge || { ar: "", en: "" },
    image: raw.image || "",
    discount: { type: discountType, value: discountVal },
    customPrice: null,
    originalPrice: null,
    validFrom: raw.validFrom ?? null,
    validTo: raw.validTo ?? null,
    active: raw.active !== false,
    sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : state.offers.length,
    status: raw.active === false ? "disabled" : "active",
    regularTotal,
    discountAmount,
    offerTotal,
    items,
  };
}

export async function handleDemoImageUpload(
  file: File,
  folder: "products" | "offers" | "branding",
) {
  let url = "/logo.png";
  try {
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      url = URL.createObjectURL(file);
    }
  } catch {
    url = "/logo.png";
  }
  return {
    url,
    key: `demo/${folder}/${Date.now()}-${file.name || "image"}`,
    provider: "demo-sandbox",
    mimeType: file.type || "image/png",
    bytes: file.size || 1024,
  };
}

export async function handleDemoApiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const state = getState();
  const method = (options?.method || "GET").toUpperCase();
  const url = new URL(path, "http://demo.local");
  const pathname = url.pathname;
  const params = url.searchParams;
  const body = parseBody(options);

  // Auth endpoints
  if (pathname === "/auth/me" && method === "GET") {
    return { user: state.user } as T;
  }
  if (pathname === "/auth/logout" && method === "POST") {
    exitDemoMode();
    return null as T;
  }
  if (pathname === "/auth/change-password" && method === "POST") {
    pushDemoAudit(state, "password_change", "staff", `Password changed by ${state.user.email}`);
    return { user: state.user } as T;
  }

  // Notifications summary
  if (pathname === "/dashboard/notifications" && method === "GET") {
    const pendingOrdersCount = state.orders.filter((o) => o.status === "whatsapp_opened").length;
    const latestOrderAt = state.orders[0]?.createdAt ?? null;
    const latestFeedbackAt = state.feedback[0]?.createdAt ?? null;
    const events = [
      ...state.orders.slice(0, 6).map((o) => ({
        id: `order:${o._id}`,
        type: "order" as const,
        title: `طلب جديد #${o.reference}`,
        body: `${o.customer?.name || "عميل تجريبي"} · ${Number(o.total || 0).toFixed(2)} ج.م`,
        targetPage: "orders" as const,
        entityId: o._id,
        createdAt: o.createdAt,
      })),
      ...state.feedback.slice(0, 6).map((fb) => ({
        id: `feedback:${fb._id}`,
        type: "feedback" as const,
        title: `رأي عميل · ${fb.rating === "better" ? "تقييم إيجابي" : fb.rating === "worse" ? "ملاحظة تحتاج تحسين" : "تقييم جيد"}`,
        body: (fb.comment || "").trim().slice(0, 72) || "بدون تعليق مكتوب",
        targetPage: "feedback" as const,
        entityId: fb._id,
        createdAt: fb.createdAt,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return {
      pendingOrdersCount,
      latestOrderAt,
      totalFeedbackCount: state.feedback.length,
      latestFeedbackAt,
      latestAuditAt: null,
      events: events.slice(0, 15),
    } as T;
  }

  // Overview & Publication
  if (pathname === "/dashboard/overview" && method === "GET") {
    return {
      categories: state.categories.length,
      products: state.products.length,
      unavailable: state.products.filter((p) => p.available === false).length,
      discounts: state.products.filter((p) => (p.discount?.value ?? 0) > 0).length,
      publication: state.publication,
    } as T;
  }
  if (pathname === "/dashboard/publication" && method === "GET") {
    return state.publication as T;
  }
  if (pathname === "/dashboard/publication/publish" && method === "POST") {
    const prev = state.publication.version;
    state.publication = {
      status: "published",
      version: prev + 1,
      publishedAt: new Date().toISOString(),
    };
    pushDemoAudit(state, "publish", "publication", `Published menu version ${state.publication.version}`, { version: prev }, { version: state.publication.version });
    return state.publication as T;
  }

  // Branding
  if (pathname === "/dashboard/branding" && method === "GET") {
    return state.branding as T;
  }
  if (pathname === "/dashboard/branding/defaults" && method === "GET") {
    return defaultBrandingData() as T;
  }
  if (pathname === "/dashboard/branding" && method === "PATCH") {
    const before = { ...state.branding };
    state.branding = {
      ...state.branding,
      ...body,
      hero: body.hero ? { ...state.branding.hero, ...body.hero } : state.branding.hero,
      footer: body.footer ? { ...state.branding.footer, ...body.footer } : state.branding.footer,
    };
    pushDemoAudit(state, "update", "branding", `Updated branding (${state.branding.businessName.ar})`, { primaryColor: before.primaryColor }, { primaryColor: state.branding.primaryColor });
    return state.branding as T;
  }

  // Categories, Products, Locations
  const resourceMatch = pathname.match(/^\/dashboard\/(categories|products|locations)(?:\/([^/]+))?(?:\/(duplicate|restore))?$/);
  if (resourceMatch) {
    const [, type, id, subAction] = resourceMatch;
    const entity = type === "categories" ? "category" : type === "products" ? "product" : "location";
    const listKey = type as "categories" | "products" | "locations";
    const list = state[listKey];

    if (method === "GET" && !id) {
      return [...list].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) as T;
    }
    if (method === "POST" && !id) {
      const created: ResourceItem = {
        _id: nextId(`demo-${entity}`, state),
        sortOrder: list.length,
        available: true,
        visible: true,
        createdAt: new Date().toISOString(),
        ...body,
      };
      list.push(created);
      const label = created.name?.ar || created.label?.ar || created._id;
      pushDemoAudit(state, "create", entity, `Created ${entity}: ${label}`, null, { name: created.name || created.label }, created._id);
      return created as T;
    }
    if (method === "POST" && id && subAction === "duplicate" && type === "products") {
      const src = list.find((item) => item._id === id);
      if (!src) throw new Error("Not found");
      const copy: ResourceItem = {
        ...src,
        _id: nextId("demo-product", state),
        name: { ar: `${src.name?.ar || ""} - نسخة`, en: `${src.name?.en || ""} - Copy` },
        createdAt: new Date().toISOString(),
      };
      list.push(copy);
      pushDemoAudit(state, "create", "product", `Duplicated product: ${copy.name?.ar}`, null, { name: copy.name }, copy._id);
      return copy as T;
    }
    if (method === "PATCH" && id) {
      const idx = list.findIndex((item) => item._id === id);
      if (idx === -1) throw new Error("Not found");
      const prev = { ...list[idx] };
      list[idx] = { ...prev, ...body };
      const label = list[idx].name?.ar || list[idx].label?.ar || id;
      pushDemoAudit(
        state,
        "update",
        entity,
        `Updated ${entity}: ${label}`,
        prev.basePrice !== undefined ? { basePrice: prev.basePrice } : null,
        list[idx].basePrice !== undefined ? { basePrice: list[idx].basePrice } : null,
        id,
      );
      return list[idx] as T;
    }
    if (method === "DELETE" && id) {
      const idx = list.findIndex((item) => item._id === id);
      if (idx === -1) throw new Error("Not found");
      const [removed] = list.splice(idx, 1);
      const label = removed.name?.ar || removed.label?.ar || id;
      pushDemoAudit(state, "delete", entity, `Deleted ${entity}: ${label}`, { name: removed.name || removed.label }, null, id);
      return removed as T;
    }
  }

  // Offers
  if (pathname === "/dashboard/offers" && method === "GET") {
    return { offers: state.offers } as T;
  }
  if (pathname === "/dashboard/offers" && method === "POST") {
    const created = buildOfferResponse(state, body);
    state.offers.push(created);
    pushDemoAudit(state, "create", "offer", `Created offer: ${created.title.ar}`, null, { title: created.title }, created._id);
    return { offer: created } as T;
  }
  if (pathname === "/dashboard/offers/reorder" && method === "PATCH") {
    const orderedIds = Array.isArray(body.orderedIds) ? (body.orderedIds as string[]) : [];
    const map = new Map(state.offers.map((o) => [o._id, o]));
    state.offers = orderedIds.map((id, idx) => ({ ...map.get(id)!, sortOrder: idx })).filter(Boolean);
    return { offers: state.offers } as T;
  }
  const offerMatch = pathname.match(/^\/dashboard\/offers\/([^/]+?)(?:\/(status))?$/);
  if (offerMatch) {
    const [, offerId, sub] = offerMatch;
    const idx = state.offers.findIndex((o) => o._id === offerId);
    if (idx === -1) throw new Error("Offer not found");
    if (method === "PATCH" && sub === "status") {
      const nextActive = Boolean(body.active);
      state.offers[idx] = { ...state.offers[idx], active: nextActive, status: nextActive ? "active" : "disabled" };
      pushDemoAudit(state, nextActive ? "enable" : "disable", "offer", `${nextActive ? "Enabled" : "Disabled"} offer: ${state.offers[idx].title.ar}`, { active: !nextActive }, { active: nextActive }, offerId);
      return { offer: state.offers[idx] } as T;
    }
    if (method === "PATCH" && !sub) {
      const updated = buildOfferResponse(state, { ...state.offers[idx], ...body }, offerId);
      state.offers[idx] = updated;
      pushDemoAudit(state, "update", "offer", `Updated offer: ${updated.title.ar}`, null, { title: updated.title }, offerId);
      return { offer: updated } as T;
    }
    if (method === "DELETE") {
      const [removed] = state.offers.splice(idx, 1);
      pushDemoAudit(state, "delete", "offer", `Deleted offer: ${removed.title.ar}`, { title: removed.title }, null, offerId);
      return null as T;
    }
  }

  // Orders & Ordering Settings
  if (pathname === "/dashboard/orders" && method === "GET") {
    const from = params.get("from");
    const to = params.get("to");
    const fromTs = from ? new Date(`${from}T00:00:00.000Z`).getTime() : null;
    const toTs = to ? new Date(`${to}T23:59:59.999Z`).getTime() : null;
    const filtered = state.orders.filter((o) => {
      const ts = new Date(o.createdAt).getTime();
      if (fromTs !== null && !Number.isNaN(fromTs) && ts < fromTs) return false;
      if (toTs !== null && !Number.isNaN(toTs) && ts > toTs) return false;
      return true;
    });
    return filtered as T;
  }
  const orderStatusMatch = pathname.match(/^\/dashboard\/orders\/([^/]+)\/status$/);
  if (orderStatusMatch && method === "PATCH") {
    const orderId = orderStatusMatch[1];
    const idx = state.orders.findIndex((o) => o._id === orderId);
    if (idx === -1) throw new Error("Order not found");
    const prevStatus = state.orders[idx].status;
    const nextStatus = body.status === "cancelled" ? "cancelled" : "confirmed";
    state.orders[idx] = { ...state.orders[idx], status: nextStatus };
    pushDemoAudit(
      state,
      "status_change",
      "order",
      `Order ${state.orders[idx].reference} status changed from ${prevStatus} to ${nextStatus}`,
      { status: prevStatus },
      { status: nextStatus },
      orderId,
    );
    return state.orders[idx] as T;
  }
  if (pathname === "/dashboard/ordering-settings" && method === "GET") {
    return state.orderingSettings as T;
  }
  if (pathname === "/dashboard/ordering-settings" && method === "PATCH") {
    state.orderingSettings = {
      orderingWhatsapp: body.orderingWhatsapp ?? state.orderingSettings.orderingWhatsapp,
      socialLinks: body.socialLinks ? { ...state.orderingSettings.socialLinks, ...body.socialLinks } : state.orderingSettings.socialLinks,
      workingHours: body.workingHours ? { ...state.orderingSettings.workingHours, ...body.workingHours } : state.orderingSettings.workingHours,
    };
    pushDemoAudit(
      state,
      "update",
      "ordering_settings",
      body.workingHours ? "Updated working hours" : "Updated WhatsApp ordering number and social links",
    );
    return state.orderingSettings as T;
  }
  if (pathname === "/dashboard/working-hours" && method === "GET") {
    return { workingHours: state.orderingSettings.workingHours } as T;
  }
  if (pathname === "/dashboard/working-hours" && method === "PATCH") {
    state.orderingSettings = {
      ...state.orderingSettings,
      workingHours: body.workingHours
        ? { ...state.orderingSettings.workingHours, ...body.workingHours }
        : state.orderingSettings.workingHours,
    };
    pushDemoAudit(state, "update", "ordering_settings", "Updated working hours");
    return { workingHours: state.orderingSettings.workingHours } as T;
  }

  // Roles
  if (pathname === "/dashboard/roles" && method === "GET") {
    const rolesWithCounts = state.roles.map((r) => ({
      ...r,
      assignedCount: state.staff.filter((u) => u.customRoleId === r._id).length,
    }));
    return { roles: rolesWithCounts } as T;
  }
  if (pathname === "/dashboard/roles" && method === "POST") {
    const name = String(body.name || "").trim();
    if (state.roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("يوجد دور آخر بنفس الاسم بالفعل. اختر اسمًا مختلفًا.");
    }
    const created: CustomRole = {
      _id: nextId("demo-role", state),
      name,
      description: String(body.description || ""),
      permissions: { ...(body.permissions || DEFAULT_EDITOR_PERMISSIONS) },
      assignedCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.roles.unshift(created);
    pushDemoAudit(state, "create", "role", `Created role: ${created.name}`, null, { name: created.name, permissions: created.permissions }, created._id);
    return { role: created } as T;
  }
  const roleIdMatch = pathname.match(/^\/dashboard\/roles\/([^/]+)$/);
  if (roleIdMatch) {
    const roleId = roleIdMatch[1];
    const idx = state.roles.findIndex((r) => r._id === roleId);
    if (idx === -1) throw new Error("لم يتم العثور على الدور المطلوب.");
    if (method === "PATCH") {
      const prev = state.roles[idx];
      const nextName = typeof body.name === "string" ? body.name.trim() : prev.name;
      const updated: CustomRole = {
        ...prev,
        name: nextName,
        description: body.description !== undefined ? String(body.description) : prev.description,
        permissions: body.permissions ? { ...prev.permissions, ...body.permissions } : prev.permissions,
        updatedAt: new Date().toISOString(),
      };
      state.roles[idx] = updated;
      state.staff = state.staff.map((u) => (u.customRoleId === roleId ? { ...u, customRoleName: nextName } : u));
      pushDemoAudit(state, "update", "role", `Updated role: ${updated.name}`, { name: prev.name }, { name: updated.name }, roleId);
      return { role: updated } as T;
    }
    if (method === "DELETE") {
      const assigned = state.staff.filter((u) => u.customRoleId === roleId).length;
      if (assigned > 0) {
        throw new Error("لا يمكن حذف هذا الدور لأن هناك موظفين معيّنين عليه. غيّر أدوارهم أولًا.");
      }
      const [removed] = state.roles.splice(idx, 1);
      pushDemoAudit(state, "delete", "role", `Deleted role: ${removed.name}`, { name: removed.name }, null, roleId);
      return null as T;
    }
  }

  // Staff
  if (pathname === "/dashboard/staff" && method === "GET") {
    return { users: state.staff } as T;
  }
  if (pathname === "/dashboard/staff" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    if (state.staff.some((u) => u.email.toLowerCase() === email)) {
      throw new Error("هذا البريد الإلكتروني مستخدم بالفعل لحساب آخر. استخدم بريدًا إلكترونيًا مختلفًا.");
    }
    const roleObj = body.roleId ? state.roles.find((r) => r._id === body.roleId) : null;
    const created: StaffUser = {
      _id: nextId("demo-staff", state),
      name: String(body.name || "").trim(),
      email,
      role: "editor",
      customRoleId: roleObj ? roleObj._id : null,
      customRoleName: roleObj ? roleObj.name : "",
      active: true,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      disabledAt: null,
    };
    state.staff.unshift(created);
    const temporaryPassword = `DemoPass!${Math.floor(1000 + Math.random() * 8999)}`;
    pushDemoAudit(
      state,
      "create",
      "staff",
      roleObj ? `Created editor account ${email} with role ${roleObj.name}` : `Created editor account ${email}`,
      null,
      { name: created.name, email, customRoleName: roleObj?.name || "محرر (افتراضي)" },
      created._id,
    );
    return { user: created, temporaryPassword } as T;
  }
  const staffMatch = pathname.match(/^\/dashboard\/staff\/([^/]+)\/(role|status|reset-password)$/);
  if (staffMatch) {
    const [, staffId, action] = staffMatch;
    const idx = state.staff.findIndex((u) => u._id === staffId);
    if (idx === -1) throw new Error("لم يتم العثور على حساب الموظف المطلوب.");
    const target = state.staff[idx];

    if (action === "role" && method === "PATCH") {
      const roleObj = body.roleId ? state.roles.find((r) => r._id === body.roleId) : null;
      const prevRole = target.customRoleName || "محرر (افتراضي)";
      const nextRole = roleObj ? roleObj.name : "محرر (افتراضي)";
      state.staff[idx] = { ...target, customRoleId: roleObj ? roleObj._id : null, customRoleName: roleObj ? roleObj.name : "" };
      pushDemoAudit(state, "update", "staff", `Updated role for ${target.email} to ${nextRole}`, { customRoleName: prevRole }, { customRoleName: nextRole }, staffId);
      return { user: state.staff[idx] } as T;
    }
    if (action === "status" && method === "PATCH") {
      const active = Boolean(body.active);
      state.staff[idx] = { ...target, active, disabledAt: active ? null : new Date().toISOString() };
      pushDemoAudit(state, active ? "enable" : "disable", "staff", `${active ? "Enabled" : "Disabled"} editor account ${target.email}`, { active: !active }, { active }, staffId);
      return { user: state.staff[idx] } as T;
    }
    if (action === "reset-password" && method === "POST") {
      state.staff[idx] = { ...target, mustChangePassword: true };
      const temporaryPassword = `DemoReset!${Math.floor(1000 + Math.random() * 8999)}`;
      pushDemoAudit(state, "password_reset", "staff", `Reset password for editor ${target.email}`, null, null, staffId);
      return { user: state.staff[idx], temporaryPassword } as T;
    }
  }

  // Audit Logs
  if (pathname === "/dashboard/audit-logs" && method === "GET") {
    const entity = params.get("entity") || "";
    const role = params.get("role") || "";
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const limit = Math.min(200, Math.max(1, Number(params.get("limit") || 50)));
    const skip = Math.max(0, Number(params.get("skip") || 0));

    const fromMs = from ? new Date(`${from}T00:00:00.000Z`).getTime() : null;
    const toMs = to ? new Date(`${to}T23:59:59.999Z`).getTime() : null;

    const filtered = state.auditLogs.filter((entry) => {
      if (entity && entry.entity !== entity) return false;
      if (role) {
        if (role === "owner" || role === "super-admin") {
          if (entry.actor.role !== role) return false;
        } else if (role === "editor") {
          if (entry.actor.role !== "editor" || Boolean(entry.actor.roleName)) return false;
        } else if (entry.actor.roleName !== role) {
          return false;
        }
      }
      if (fromMs || toMs) {
        const ts = entry.createdAt ? new Date(entry.createdAt).getTime() : 0;
        if (fromMs && ts < fromMs) return false;
        if (toMs && ts > toMs) return false;
      }
      return true;
    });

    const slice = filtered.slice(skip, skip + limit);
    const hasMore = skip + slice.length < filtered.length;
    return {
      logs: slice,
      hasMore,
      nextSkip: hasMore ? skip + slice.length : null,
    } as T;
  }

  // Analytics
  if (pathname === "/dashboard/analytics" && method === "GET") {
    const from = params.get("from") || state.dailySeries[0]?.date || "";
    const to = params.get("to") || state.dailySeries[state.dailySeries.length - 1]?.date || "";
    const series = state.dailySeries.filter((p) => (!from || p.date >= from) && (!to || p.date <= to));
    let menuViews = 0;
    let productViews = 0;
    let addToCart = 0;
    let checkoutClicks = 0;
    for (const p of series) {
      menuViews += p.menuViews;
      productViews += p.productViews;
      addToCart += p.addToCart;
      checkoutClicks += p.checkoutClicks;
    }
    const confirmedOrders = state.orders.filter((o) => o.status === "confirmed").length;
    const cancelledOrders = state.orders.filter((o) => o.status === "cancelled").length;
    const pendingOrders = state.orders.filter((o) => o.status === "whatsapp_opened").length;

    const isSingleDay = Boolean(from && to && from === to);
    const hourlyWeights = [
      0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 5,
      6, 8, 9, 8, 7, 9, 11, 13, 12, 9, 6, 3,
    ];
    const weightSum = hourlyWeights.reduce((a, b) => a + b, 0) || 1;
    const hourlySeries = isSingleDay
      ? hourlyWeights.map((w, hour) => ({
          hour,
          menuViews: Math.round((menuViews * w) / weightSum),
          productViews: Math.round((productViews * w) / weightSum),
          addToCart: Math.round((addToCart * w) / weightSum),
          checkoutClicks: Math.round((checkoutClicks * w) / weightSum),
        }))
      : undefined;

    const analytics: AnalyticsData = {
      range: { from, to },
      summary: {
        menuViews,
        productViews,
        addToCart,
        checkoutClicks,
        orderStarts: state.orders.length,
        confirmedOrders,
        cancelledOrders,
        pendingOrders,
      },
      mostRequestedProducts: [
        { productId: "demo-prod-1", name: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" }, salesUnit: "kg", orderCount: 14, confirmedOrderCount: 11, totalQuantity: 8.5, confirmedQuantity: 6.5 },
        { productId: "demo-prod-3", name: { ar: "تورتة شوكولاتة بلجيكية", en: "Belgian Chocolate Cake" }, salesUnit: "piece", orderCount: 9, confirmedOrderCount: 7, totalQuantity: 9, confirmedQuantity: 7 },
        { productId: "demo-prod-5", name: { ar: "تشيز كيك لوتس", en: "Lotus Cheesecake" }, salesUnit: "piece", orderCount: 7, confirmedOrderCount: 5, totalQuantity: 15, confirmedQuantity: 11 },
      ],
      productInterest: [
        { productId: "demo-prod-2", name: { ar: "كنافة مانجو", en: "Mango Kunafa" }, productViews: 195, addToCart: 68 },
        { productId: "demo-prod-1", name: { ar: "بقلاوة مشكلة بالمكسرات", en: "Mixed Nut Baklava" }, productViews: 162, addToCart: 59 },
        { productId: "demo-prod-3", name: { ar: "تورتة شوكولاتة بلجيكية", en: "Belgian Chocolate Cake" }, productViews: 140, addToCart: 44 },
      ],
      dailySeries: series,
      ...(hourlySeries ? { hourlySeries } : {}),
    };
    return analytics as T;
  }

  // Feedback
  if (pathname === "/dashboard/feedback" && method === "GET") {
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const fromMs = from ? new Date(`${from}T00:00:00.000Z`).getTime() : null;
    const toMs = to ? new Date(`${to}T23:59:59.999Z`).getTime() : null;
    const entries = state.feedback.filter((f) => {
      const ts = new Date(f.createdAt).getTime();
      if (fromMs && ts < fromMs) return false;
      if (toMs && ts > toMs) return false;
      return true;
    });
    const counts = { better: 0, same: 0, worse: 0 };
    for (const e of entries) counts[e.rating] += 1;
    const total = entries.length;
    const pct = (part: number) => (total ? Math.round(((part / total) * 100 + Number.EPSILON) * 10) / 10 : 0);
    const feedbackRes: FeedbackData = {
      total,
      counts,
      percentages: {
        better: pct(counts.better),
        same: pct(counts.same),
        worse: pct(counts.worse),
      },
      recentComments: entries.filter((e) => e.comment || e.contactName || e.contactPhone),
    };
    return feedbackRes as T;
  }

  // Feedback approval toggle
  const feedbackApprovalMatch = pathname.match(/^\/dashboard\/feedback\/([^/]+)\/approval$/);
  if (feedbackApprovalMatch && method === "PATCH") {
    const id = feedbackApprovalMatch[1];
    const entry = state.feedback.find((f) => f._id === id);
    if (!entry) throw new Error("Feedback entry not found");
    if (body.approved && entry.allowPublicReview !== true) throw new Error("Customer consent is required to publish this review");
    entry.approvedForPublic = Boolean(body.approved);
    return {
      _id: entry._id,
      approvedForPublic: entry.approvedForPublic,
      approvedAt: entry.approvedForPublic ? new Date().toISOString() : null,
    } as T;
  }

  // QR
  if (pathname === "/dashboard/qr" && method === "GET") {
    const target = params.get("target") === "menu" ? "menu" : "home";
    const homeUrl = (import.meta.env.VITE_PUBLIC_MENU_URL || "https://walid-menu.vercel.app/waleed-eltantawy").replace(/\/+$/, "");
    const menuUrl = homeUrl.endsWith("/menu") ? homeUrl : `${homeUrl}/menu`;
    const url = target === "menu" ? menuUrl : homeUrl;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><rect x="10" y="10" width="32" height="32" fill="none" stroke="#103f3e" stroke-width="6"/><rect x="20" y="20" width="12" height="12" fill="#103f3e"/><rect x="78" y="10" width="32" height="32" fill="none" stroke="#103f3e" stroke-width="6"/><rect x="88" y="20" width="12" height="12" fill="#103f3e"/><rect x="10" y="78" width="32" height="32" fill="none" stroke="#103f3e" stroke-width="6"/><rect x="20" y="88" width="12" height="12" fill="#103f3e"/><path d="M52 14h16v16H52zm0 28h16v16H52zm-38 14h24v12H14zm64 0h32v14H78zM52 72h16v38H52zm28 16h24v22H80z" fill="#103f3e"/></svg>`;
    const encoded = typeof btoa === "function" ? btoa(svg) : "";
    return {
      url,
      homeUrl,
      menuUrl,
      target,
      svg,
      png: encoded ? `data:image/svg+xml;base64,${encoded}` : "/logo.png",
    } as T;
  }

  // Upload cleanup
  if (pathname === "/dashboard/uploads/image" && method === "DELETE") {
    return { deleted: true } as T;
  }

  throw new Error(`Demo endpoint not implemented: ${method} ${pathname}`);
}
