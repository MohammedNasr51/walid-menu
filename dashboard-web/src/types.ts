export type LocalizedText = { ar: string; en: string };
export type SectionKey =
  | "overview"
  | "branding"
  | "categories"
  | "products"
  | "offers"
  | "orders"
  | "ordering_settings"
  | "analytics"
  | "feedback"
  | "locations"
  | "qr"
  | "staff"
  | "audit_logs";
export type PermissionLevel = "none" | "view" | "edit";
export type PermissionsMap = Record<SectionKey, PermissionLevel>;
export type CustomRole = {
  _id: string;
  name: string;
  description: string;
  permissions: PermissionsMap;
  assignedCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};
export type User = {
  _id?: string;
  name: string;
  email: string;
  role: string;
  customRoleId?: string | null;
  customRoleName?: string;
  permissions?: PermissionsMap;
  isSuperAdmin?: boolean;
  mustChangePassword?: boolean;
};
export type StaffUser = {
  _id: string;
  name: string;
  email: string;
  role: "owner" | "editor" | "super-admin";
  customRoleId?: string | null;
  customRoleName?: string;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string | null;
  disabledAt: string | null;
};
export type AuditLogEntry = {
  _id: string;
  createdAt: string | null;
  actor: {
    userId: string | null;
    name: string;
    email: string;
    role: string;
    roleName?: string;
  };
  action: string;
  entity: string;
  entityId: string | null;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  isLegacy: boolean;
};
export type AnalyticsData = {
  range: { from: string; to: string };
  summary: {
    menuViews: number;
    productViews: number;
    addToCart: number;
    checkoutClicks: number;
    orderStarts: number;
    confirmedOrders: number;
    cancelledOrders: number;
    pendingOrders: number;
  };
  mostRequestedProducts: Array<{
    productId: string;
    name: LocalizedText;
    salesUnit: "piece" | "kg";
    orderCount: number;
    confirmedOrderCount: number;
    totalQuantity: number;
    confirmedQuantity: number;
  }>;
  productInterest: Array<{
    productId: string;
    name: LocalizedText;
    productViews: number;
    addToCart: number;
  }>;
  dailySeries: Array<{
    date: string;
    menuViews: number;
    productViews: number;
    addToCart: number;
    checkoutClicks: number;
  }>;
  hourlySeries?: Array<{
    hour: number;
    menuViews: number;
    productViews: number;
    addToCart: number;
    checkoutClicks: number;
  }>;
};
export type FeedbackData = {
  total: number;
  counts: { better: number; same: number; worse: number };
  percentages: { better: number; same: number; worse: number };
  recentComments: Array<{
    _id: string;
    rating: "better" | "same" | "worse";
    comment: string;
    contactName?: string;
    contactPhone?: string;
    locale: "ar" | "en";
    allowPublicReview?: boolean;
    approvedForPublic?: boolean;
    createdAt: string | null;
  }>;
};
export type OfferChoiceSelection = {
  groupIndex: number;
  choiceIndexes: number[];
};
export type DashboardOfferItem = {
  productId: string;
  productName: LocalizedText;
  salesUnit: "piece" | "kg";
  available: boolean;
  quantity: number;
  choices: OfferChoiceSelection[];
  choiceLabels: Array<{ groupName: LocalizedText; choiceName: LocalizedText; priceDelta: number }>;
  note: string;
  unitPrice: number;
  regularLineTotal: number;
  discountAmount: number;
  lineTotal: number;
};
export type DashboardOffer = {
  _id: string;
  title: LocalizedText;
  description: LocalizedText;
  badge: LocalizedText;
  image: string;
  discount: { type: "none" | "percentage" | "fixed"; value: number };
  customPrice?: number | null;
  originalPrice?: number | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  sortOrder: number;
  status: "active" | "scheduled" | "expired" | "disabled" | "unavailable_items";
  regularTotal: number;
  discountAmount: number;
  offerTotal: number;
  items: DashboardOfferItem[];
  updatedAt?: string | null;
};
export type PageId =
  | "overview"
  | "branding"
  | "categories"
  | "products"
  | "locations"
  | "orders"
  | "ordering-settings"
  | "offers"
  | "analytics"
  | "feedback"
  | "staff"
  | "roles"
  | "audit-logs"
  | "qr"
  | "account";
export type ResourceType = "categories" | "products" | "locations";
export type ResourceItem = {
  _id: string;
  parentId?: string | null;
  name?: LocalizedText;
  label?: LocalizedText;
  description?: LocalizedText;
  image?: string;
  address?: LocalizedText;
  openingHours?: LocalizedText;
  phone?: string;
  mapUrl?: string;
  categoryId?: string;
  basePrice?: number;
  salesUnit?: "piece" | "kg";
  oldPrice?: number;
  discount?: { type: "percentage" | "fixed" | "none"; value: number };
  variantGroups?: Array<{
    name: LocalizedText;
    type: "single" | "multi";
    required: boolean;
    choices: Array<{ name: LocalizedText; priceDelta: number }>;
  }>;
  extraGroups?: Array<{
    name: LocalizedText;
    type: "single" | "multi";
    required: boolean;
    choices: Array<{ name: LocalizedText; priceDelta: number }>;
  }>;
  available?: boolean;
  featured?: boolean;
  visible?: boolean;
  sortOrder?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
};
