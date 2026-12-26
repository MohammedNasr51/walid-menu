export type Language = "ar" | "en";
export type Theme = "light" | "dark";
export type LocalizedText = { ar: string; en: string };

export type Choice = { name: LocalizedText; priceDelta: number };
export type OptionGroup = {
  name: LocalizedText;
  type: "single" | "multi";
  required: boolean;
  choices: Choice[];
};

export type SmartBadgeKey = "new" | "most_ordered" | "most_viewed";

export type Product = {
  _id: string;
  slug?: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  image?: string;
  basePrice: number;
  salesUnit?: "piece" | "kg";
  oldPrice?: number;
  discount?: { type: "percentage" | "fixed" | "none"; value: number };
  available: boolean;
  featured: boolean;
  tags: LocalizedText[];
  smartBadges?: SmartBadgeKey[];
  variantGroups: OptionGroup[];
  extraGroups: OptionGroup[];
};

export type Offer = {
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
  sortOrder: number;
  regularTotal: number;
  discountAmount: number;
  offerTotal: number;
  items: Array<{
    productId: string;
    productName: LocalizedText;
    salesUnit: "piece" | "kg";
    quantity: number;
    choices: Array<{ groupIndex: number; choiceIndexes: number[] }>;
    choiceLabels: Array<{ groupName: LocalizedText; choiceName: LocalizedText; priceDelta: number }>;
    note: string;
    unitPrice: number;
    regularLineTotal: number;
    discountAmount: number;
    lineTotal: number;
  }>;
};

export type Category = {
  _id: string;
  parentId?: string | null;
  name: LocalizedText;
  description: LocalizedText;
};

export type Location = {
  _id: string;
  label: LocalizedText;
  address: LocalizedText;
  openingHours: LocalizedText;
  phone: string;
  mapUrl?: string;
};

export type WorkingHoursConfig = {
  enabled: boolean;
  timezone: string;
  openTime: string;
  closeTime: string;
  days: number[];
  bannerTitle?: LocalizedText;
  bannerMessage?: LocalizedText;
  cartMessage?: LocalizedText;
};

export type DeliverySettings = {
  feeMode: "by_area" | "fixed" | "free";
  fixedFee: number;
  note?: LocalizedText;
};

export type PublicReview = {
  _id: string;
  rating: "better" | "same" | "worse";
  comment: string;
  name?: string;
  locale: Language;
  createdAt: string | null;
};

export type MenuData = {
  tenant: {
    socialLinks?: {
      facebook?: string;
      instagram?: string;
      tiktok?: string;
      whatsapp?: string;
    };
    orderingWhatsapp?: string;
    workingHours?: WorkingHoursConfig;
    deliverySettings?: DeliverySettings;
  };
  branding: {
    businessName: LocalizedText;
    slogan: LocalizedText;
    logo?: string;
    coverImage?: string;
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
    arabicFont?: string;
    englishFont?: string;
    cardStyle?: "soft" | "rounded" | "minimal";
    layout?: "grid" | "list";
    showProductImages?: boolean;
    showSmartBadges?: boolean;
    hero?: {
      eyebrow?: LocalizedText;
      title?: LocalizedText;
      description?: LocalizedText;
      logo?: string;
    };
    footer?: {
      tagline?: LocalizedText;
      note?: LocalizedText;
      showLogo?: boolean;
      showShareButton?: boolean;
    };
    landing?: {
      showOffers?: boolean;
      showCategories?: boolean;
      showPicks?: boolean;
      showLocations?: boolean;
      showReviews?: boolean;
      picksEyebrow?: LocalizedText;
      picksTitle?: LocalizedText;
      pickProductIds?: string[];
      pickCategoryIds?: string[];
    };
  };
  categories: Category[];
  products: Product[];
  locations: Location[];
  offers?: Offer[];
  publicReviews?: PublicReview[];
};

export type Translate = (value?: LocalizedText) => string;
