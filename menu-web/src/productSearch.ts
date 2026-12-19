import type { Language, Product, SmartBadgeKey } from "./types";

export type ProductSort = "default" | "price-asc" | "price-desc" | "featured" | "name-asc";
export type ProductUnitFilter = "all" | "piece" | "kg";
export const ALL_CATEGORY_ID = "__all__";

export type ProductFilterOptions = {
  availableOnly?: boolean;
  discountedOnly?: boolean;
  featuredOnly?: boolean;
  favoritesOnly?: boolean;
  favoriteIds?: ReadonlySet<string>;
  allowedCategoryIds?: ReadonlySet<string>;
  smartBadge?: SmartBadgeKey | "all";
  salesUnit?: ProductUnitFilter;
  sortBy?: ProductSort;
  language?: Language;
};

export function hasProductDiscount(product: Product): boolean {
  if (product.discount && product.discount.type !== "none" && product.discount.value > 0) return true;
  return typeof product.oldPrice === "number" && product.oldPrice > product.basePrice;
}

export function filterProducts(
  products: Product[],
  selectedCategoryId: string,
  search: string,
  options?: ProductFilterOptions,
): Product[] {
  const query = search.trim().toLocaleLowerCase();
  const filtered = products.filter((product) => {
    if (!query && !options?.favoritesOnly && selectedCategoryId !== ALL_CATEGORY_ID) {
      if (options?.allowedCategoryIds) {
        if (!options.allowedCategoryIds.has(product.categoryId)) return false;
      } else if (product.categoryId !== selectedCategoryId) {
        return false;
      }
    } else if (query) {
      const text = `${product.name.ar} ${product.name.en} ${product.description.ar} ${product.description.en}`.toLocaleLowerCase();
      if (!text.includes(query)) return false;
    }

    if (options?.favoritesOnly && !options.favoriteIds?.has(product._id)) return false;
    if (options?.availableOnly && !product.available) return false;
    if (options?.discountedOnly && !hasProductDiscount(product)) return false;
    if (options?.featuredOnly && !product.featured) return false;
    if (options?.smartBadge && options.smartBadge !== "all") {
      if (!product.smartBadges?.includes(options.smartBadge)) return false;
    }
    if (options?.salesUnit && options.salesUnit !== "all") {
      const unit = product.salesUnit === "kg" ? "kg" : "piece";
      if (unit !== options.salesUnit) return false;
    }
    return true;
  });

  const sortBy = options?.sortBy || "default";
  if (sortBy === "default") return filtered;

  const lang = options?.language || "ar";
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case "price-asc":
        return a.basePrice - b.basePrice;
      case "price-desc":
        return b.basePrice - a.basePrice;
      case "featured": {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return a.basePrice - b.basePrice;
      }
      case "name-asc": {
        const nameA = (a.name[lang] || a.name.ar || a.name.en).trim();
        const nameB = (b.name[lang] || b.name.ar || b.name.en).trim();
        return nameA.localeCompare(nameB, lang);
      }
      default:
        return 0;
    }
  });
  return sorted;
}
