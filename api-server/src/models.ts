import mongoose from "mongoose";
const L = {
  ar: { type: String, default: "" },
  en: { type: String, default: "" },
};
const base = {
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
};
export const Tenant = mongoose.model(
  "Tenant",
  new mongoose.Schema(
    {
      name: L,
      slug: { type: String, unique: true },
      status: { type: String, default: "active" },
      defaultLocale: { type: String, default: "ar" },
      supportedLocales: { type: [String], default: ["ar", "en"] },
      currency: { type: String, default: "EGP" },
      orderingWhatsapp: { type: String, default: "" },
      socialLinks: {
        facebook: { type: String, default: "" },
        instagram: { type: String, default: "" },
        tiktok: { type: String, default: "" },
        whatsapp: { type: String, default: "" },
      },
      workingHours: {
        enabled: { type: Boolean, default: false },
        timezone: { type: String, default: "Africa/Cairo" },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "23:00" },
        days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
        bannerTitle: L,
        bannerMessage: L,
        cartMessage: L,
      },
      deliverySettings: {
        feeMode: { type: String, enum: ["by_area", "fixed", "free"], default: "by_area" },
        fixedFee: { type: Number, default: 0 },
        note: L,
      },
      renewalDate: Date,
    },
    { timestamps: true },
  ),
);
export const User = mongoose.model(
  "User",
  new mongoose.Schema(
    {
      ...base,
      name: String,
      email: { type: String, unique: true },
      passwordHash: String,
      role: { type: String, enum: ["owner", "editor", "super-admin"] },
      customRoleId: { type: mongoose.Schema.Types.ObjectId, ref: "Role", default: null },
      customRoleName: { type: String, default: "" },
      active: { type: Boolean, default: true },
      mustChangePassword: { type: Boolean, default: false },
      tokenVersion: { type: Number, default: 0 },
      disabledAt: { type: Date, default: null },
    },
    { timestamps: true },
  ).index({ tenantId: 1, createdAt: -1 }),
);
export const Role = mongoose.model(
  "Role",
  new mongoose.Schema(
    {
      ...base,
      name: { type: String, required: true, trim: true, maxlength: 60 },
      nameNormalized: { type: String, required: true, trim: true, lowercase: true },
      description: { type: String, default: "", trim: true, maxlength: 200 },
      permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    { timestamps: true },
  ).index({ tenantId: 1, nameNormalized: 1 }, { unique: true }),
);
export const Branding = mongoose.model(
  "Branding",
  new mongoose.Schema(
    {
      ...base,
      businessName: L,
      slogan: L,
      logo: String,
      coverImage: String,
      primaryColor: String,
      secondaryColor: String,
      backgroundColor: String,
      arabicFont: String,
      englishFont: String,
      cardStyle: String,
      layout: { type: String, enum: ["grid", "list"] },
      showProductImages: Boolean,
      showSmartBadges: { type: Boolean, default: true },
      hero: {
        eyebrow: L,
        title: L,
        description: L,
        logo: { type: String, default: "" },
      },
      footer: {
        tagline: L,
        note: L,
        showLogo: { type: Boolean, default: true },
        showShareButton: { type: Boolean, default: true },
      },
      landing: {
        showOffers: { type: Boolean, default: true },
        showCategories: { type: Boolean, default: true },
        showPicks: { type: Boolean, default: true },
        showLocations: { type: Boolean, default: true },
        showReviews: { type: Boolean, default: true },
        picksEyebrow: L,
        picksTitle: L,
        pickProductIds: [{ type: String }],
        pickCategoryIds: [{ type: String }],
      },
    },
    { timestamps: true },
  ),
);
export const Category = mongoose.model(
  "Category",
  new mongoose.Schema(
    {
      ...base,
      parentId: { type: mongoose.Schema.Types.ObjectId, default: null },
      name: L,
      description: L,
      image: String,
      sortOrder: Number,
      visible: Boolean,
      deletedAt: Date,
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, sortOrder: 1 })
    .index({ tenantId: 1, deletedAt: 1, sortOrder: 1 }),
);
const choice = new mongoose.Schema(
  { name: L, priceDelta: { type: Number, default: 0 } },
  { _id: false },
);
const group = new mongoose.Schema(
  {
    name: L,
    type: { type: String, enum: ["single", "multi"] },
    required: Boolean,
    choices: [choice],
  },
  { _id: false },
);
export const Product = mongoose.model(
  "Product",
  new mongoose.Schema(
    {
      ...base,
      categoryId: { type: mongoose.Schema.Types.ObjectId, required: true },
      slug: { type: String, trim: true, default: "" },
      name: L,
      description: L,
      image: String,
      salesUnit: { type: String, enum: ["piece", "kg"], default: "piece" },
      basePrice: Number,
      oldPrice: Number,
      discount: {
        type: {
          type: String,
          enum: ["percentage", "fixed", "none"],
          default: "none",
        },
        value: { type: Number, default: 0 },
      },
      available: Boolean,
      featured: Boolean,
      tags: [L],
      variantGroups: [group],
      extraGroups: [group],
      sortOrder: Number,
      deletedAt: Date,
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, categoryId: 1, sortOrder: 1 })
    .index({ tenantId: 1, deletedAt: 1, sortOrder: 1 }),
);
export const Location = mongoose.model(
  "Location",
  new mongoose.Schema(
    {
      ...base,
      label: L,
      address: L,
      phone: String,
      mapUrl: String,
      openingHours: L,
      sortOrder: Number,
      visible: Boolean,
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, sortOrder: 1 })
    .index({ tenantId: 1, visible: 1, sortOrder: 1 }),
);
export const MenuPublication = mongoose.model(
  "MenuPublication",
  new mongoose.Schema(
    {
      ...base,
      status: { type: String, enum: ["draft", "published"] },
      publishedAt: Date,
      version: Number,
      cacheVersion: { type: Number, default: 0 },
      catalogVersion: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);
export const AuditLog = mongoose.model(
  "AuditLog",
  new mongoose.Schema(
    {
      ...base,
      userId: mongoose.Schema.Types.ObjectId,
      actorName: String,
      actorEmail: String,
      actorRole: String,
      actorRoleName: { type: String, default: "" },
      action: String,
      entity: String,
      entityId: mongoose.Schema.Types.ObjectId,
      summary: String,
      before: mongoose.Schema.Types.Mixed,
      after: mongoose.Schema.Types.Mixed,
      metadata: mongoose.Schema.Types.Mixed,
    },
    { timestamps: true },
  ).index({ tenantId: 1, createdAt: -1 }),
);
export const Domain = mongoose.model(
  "Domain",
  new mongoose.Schema(
    { ...base, hostname: String, verified: Boolean },
    { timestamps: true },
  ).index({ tenantId: 1, hostname: 1 }, { unique: true }),
);
const orderChoiceSnapshot = new mongoose.Schema(
  {
    groupName: L,
    choiceName: L,
    priceDelta: { type: Number, required: true, default: 0 },
    quantity: { type: Number, default: 1 },
    kind: { type: String, enum: ["variant", "extra"], default: "variant" },
  },
  { _id: false },
);
const orderItemSnapshot = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: L,
    salesUnit: { type: String, enum: ["piece", "kg"], required: true },
    quantity: { type: Number, required: true },
    basePrice: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    regularLineTotal: { type: Number },
    discountAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, required: true },
    note: { type: String, default: "" },
    choices: [orderChoiceSnapshot],
    offerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    offerTitle: L,
  },
  { _id: false },
);
export const Order = mongoose.model(
  "Order",
  new mongoose.Schema(
    {
      ...base,
      attemptId: { type: String, required: true },
      reference: { type: String, required: true },
      locale: { type: String, enum: ["ar", "en"], default: "ar" },
      status: {
        type: String,
        enum: ["whatsapp_opened", "confirmed", "cancelled"],
        default: "whatsapp_opened",
      },
      items: { type: [orderItemSnapshot], required: true },
      deliveryFee: { type: Number, default: 0 },
      total: { type: Number, required: true },
      orderNote: { type: String, default: "", maxlength: 500 },
      whatsappUrl: { type: String, required: true },
      customer: {
        orderType: { type: String, enum: ["delivery", "pickup"], default: "delivery" },
        name: { type: String, default: "", maxlength: 100 },
        phone: { type: String, default: "", maxlength: 30 },
        address: { type: String, default: "", maxlength: 300 },
        branch: { type: String, default: "", maxlength: 120 },
      },
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, attemptId: 1 }, { unique: true })
    .index({ tenantId: 1, reference: 1 }, { unique: true })
    .index({ tenantId: 1, createdAt: -1 }),
);
export const AnalyticsBucket = mongoose.model(
  "AnalyticsBucket",
  new mongoose.Schema(
    {
      ...base,
      bucketDate: { type: String, required: true },
      type: {
        type: String,
        enum: ["menu_view", "product_view", "add_to_cart", "checkout_click"],
        required: true,
      },
      productId: { type: mongoose.Schema.Types.ObjectId, default: null },
      geoScope: { type: String, enum: ["local", "outside"], default: "local" },
      count: { type: Number, required: true, default: 0 },
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, bucketDate: 1, type: 1, productId: 1 }, { unique: true })
    .index({ tenantId: 1, bucketDate: -1 }),
);
export const AnalyticsHourlyBucket = mongoose.model(
  "AnalyticsHourlyBucket",
  new mongoose.Schema(
    {
      ...base,
      bucketDate: { type: String, required: true },
      hour: { type: Number, required: true, min: 0, max: 23 },
      type: {
        type: String,
        enum: ["menu_view", "product_view", "add_to_cart", "checkout_click"],
        required: true,
      },
      geoScope: { type: String, enum: ["local", "outside"], default: "local" },
      count: { type: Number, required: true, default: 0 },
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, bucketDate: 1, hour: 1, type: 1 }, { unique: true })
    .index({ tenantId: 1, bucketDate: -1 }),
);
export const Feedback = mongoose.model(
  "Feedback",
  new mongoose.Schema(
    {
      ...base,
      rating: { type: String, enum: ["better", "same", "worse"], required: true },
      comment: { type: String, default: "", maxlength: 500 },
      contactName: { type: String, default: "", maxlength: 100 },
      contactPhone: { type: String, default: "", maxlength: 30 },
      locale: { type: String, enum: ["ar", "en"], default: "ar" },
      allowPublicReview: { type: Boolean, default: false },
      approvedForPublic: { type: Boolean, default: false },
      approvedAt: { type: Date, default: null },
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, createdAt: -1 })
    .index({ tenantId: 1, approvedForPublic: 1, createdAt: -1 }),
);
const offerChoiceSelection = new mongoose.Schema(
  {
    groupIndex: { type: Number, required: true },
    choiceIndexes: { type: [Number], default: [] },
  },
  { _id: false },
);
const offerItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, required: true },
    quantity: { type: Number, required: true },
    choices: { type: [offerChoiceSelection], default: [] },
    note: { type: String, default: "" },
  },
  { _id: false },
);
export const Offer = mongoose.model(
  "Offer",
  new mongoose.Schema(
    {
      ...base,
      title: L,
      description: L,
      badge: L,
      image: { type: String, default: "" },
      discount: {
        type: {
          type: String,
          enum: ["none", "percentage", "fixed"],
          default: "none",
        },
        value: { type: Number, default: 0 },
      },
      customPrice: { type: Number, default: null },
      originalPrice: { type: Number, default: null },
      items: { type: [offerItemSchema], default: [] },
      validFrom: { type: Date, default: null },
      validTo: { type: Date, default: null },
      active: { type: Boolean, default: true },
      sortOrder: { type: Number, default: 0 },
    },
    { timestamps: true },
  )
    .index({ tenantId: 1, sortOrder: 1, createdAt: -1 })
    .index({ tenantId: 1, active: 1, validFrom: 1, validTo: 1 }),
);
