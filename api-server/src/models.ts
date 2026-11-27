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
      socialLinks: { facebook: String, instagram: String, whatsapp: String },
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
    },
    { timestamps: true },
  ),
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
  ).index({ tenantId: 1, sortOrder: 1 }),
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
      name: L,
      description: L,
      image: String,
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
  ).index({ tenantId: 1, categoryId: 1, sortOrder: 1 }),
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
  ).index({ tenantId: 1, sortOrder: 1 }),
);
export const MenuPublication = mongoose.model(
  "MenuPublication",
  new mongoose.Schema(
    {
      ...base,
      status: { type: String, enum: ["draft", "published"] },
      publishedAt: Date,
      version: Number,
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
      action: String,
      entity: String,
      entityId: mongoose.Schema.Types.ObjectId,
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
