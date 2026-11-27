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

export type Product = {
  _id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  image?: string;
  basePrice: number;
  oldPrice?: number;
  discount?: { type: "percentage" | "fixed" | "none"; value: number };
  available: boolean;
  featured: boolean;
  tags: LocalizedText[];
  variantGroups: OptionGroup[];
  extraGroups: OptionGroup[];
};

export type Category = {
  _id: string;
  name: LocalizedText;
  description: LocalizedText;
};

export type Location = {
  _id: string;
  label: LocalizedText;
  address: LocalizedText;
  openingHours: LocalizedText;
  phone: string;
};

export type MenuData = {
  tenant: {
    socialLinks: { facebook?: string; instagram?: string };
  };
  branding: {
    businessName: LocalizedText;
    slogan: LocalizedText;
    logo?: string;
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
    arabicFont?: string;
    englishFont?: string;
    cardStyle?: "soft" | "rounded" | "minimal";
    layout?: "grid" | "list";
    showProductImages?: boolean;
  };
  categories: Category[];
  products: Product[];
  locations: Location[];
};

export type Translate = (value?: LocalizedText) => string;
