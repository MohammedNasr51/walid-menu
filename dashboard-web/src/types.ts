export type LocalizedText = { ar: string; en: string };
export type User = { name: string; email: string; role: string };
export type PageId = "overview" | "branding" | "categories" | "products" | "locations" | "qr" | "account";
export type ResourceType = "categories" | "products" | "locations";
export type ResourceItem = {
  _id: string;
  name?: LocalizedText;
  label?: LocalizedText;
  description?: LocalizedText;
  image?: string;
  address?: LocalizedText;
  openingHours?: LocalizedText;
  phone?: string;
  categoryId?: string;
  basePrice?: number;
  oldPrice?: number;
  discount?: { type: "percentage" | "fixed" | "none"; value: number };
  variantGroups?: Array<{
    name: LocalizedText;
    type: "single" | "multi";
    required: boolean;
    choices: Array<{ name: LocalizedText; priceDelta: number }>;
  }>;
  available?: boolean;
  featured?: boolean;
  visible?: boolean;
  sortOrder?: number;
};
