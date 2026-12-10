import type { ResourceItem, ResourceType } from "./types";

export type ResourceStatusFilter = "all" | "active" | "inactive";
export type ResourceUnitFilter = "all" | "piece" | "kg";
export type ResourceSort =
  | "order-asc"
  | "newest"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "price-asc"
  | "price-desc";

export type ResourceFilterState = {
  search: string;
  status: ResourceStatusFilter;
  categoryId: string;
  salesUnit: ResourceUnitFilter;
  featuredOnly: boolean;
  discountedOnly: boolean;
  sortBy: ResourceSort;
};

export const DEFAULT_RESOURCE_FILTERS: ResourceFilterState = {
  search: "",
  status: "all",
  categoryId: "all",
  salesUnit: "all",
  featuredOnly: false,
  discountedOnly: false,
  sortBy: "order-asc",
};

function hasDiscount(item: ResourceItem): boolean {
  if (item.discount && item.discount.type !== "none" && item.discount.value > 0) return true;
  return typeof item.oldPrice === "number" && typeof item.basePrice === "number" && item.oldPrice > item.basePrice;
}

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export function getResourceTimestamp(item: Pick<ResourceItem, "_id" | "createdAt">): number {
  if (item.createdAt) {
    const parsed = Date.parse(item.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (typeof item._id === "string" && OBJECT_ID_RE.test(item._id)) {
    return parseInt(item._id.slice(0, 8), 16) * 1000;
  }
  return 0;
}

function displayName(item: ResourceItem): string {
  return (item.name?.ar || item.label?.ar || item.name?.en || item.label?.en || "").trim();
}

export function filterAndSortResources(
  items: ResourceItem[],
  type: ResourceType,
  filters: ResourceFilterState,
): ResourceItem[] {
  const query = filters.search.trim().toLocaleLowerCase();

  const filtered = items.filter((item) => {
    if (query) {
      const haystack = [
        item.name?.ar,
        item.name?.en,
        item.label?.ar,
        item.label?.en,
        item.description?.ar,
        item.description?.en,
        item.address?.ar,
        item.address?.en,
        item.phone,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      if (!haystack.includes(query)) return false;
    }

    const isActive = type === "products" ? item.available !== false : item.visible !== false;
    if (filters.status === "active" && !isActive) return false;
    if (filters.status === "inactive" && isActive) return false;

    if (type === "products") {
      if (filters.categoryId !== "all" && item.categoryId !== filters.categoryId) return false;
      const unit = item.salesUnit === "kg" ? "kg" : "piece";
      if (filters.salesUnit !== "all" && unit !== filters.salesUnit) return false;
      if (filters.featuredOnly && !item.featured) return false;
      if (filters.discountedOnly && !hasDiscount(item)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case "newest": {
        const diff = getResourceTimestamp(b) - getResourceTimestamp(a);
        return diff !== 0 ? diff : (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      }
      case "oldest": {
        const diff = getResourceTimestamp(a) - getResourceTimestamp(b);
        return diff !== 0 ? diff : (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      }
      case "name-asc":
        return displayName(a).localeCompare(displayName(b), "ar");
      case "name-desc":
        return displayName(b).localeCompare(displayName(a), "ar");
      case "price-asc":
        return (a.basePrice ?? 0) - (b.basePrice ?? 0);
      case "price-desc":
        return (b.basePrice ?? 0) - (a.basePrice ?? 0);
      case "order-asc":
      default:
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    }
  });

  return sorted;
}
