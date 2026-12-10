import { describe, expect, it } from "vitest";
import { DEFAULT_RESOURCE_FILTERS, filterAndSortResources } from "./resourceFilter";
import type { ResourceItem } from "./types";

const products: ResourceItem[] = [
  {
    _id: "p1",
    name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
    categoryId: "c1",
    basePrice: 120,
    salesUnit: "piece",
    available: true,
    featured: true,
    discount: { type: "percentage", value: 15 },
    sortOrder: 2,
  },
  {
    _id: "p2",
    name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
    categoryId: "c1",
    basePrice: 240,
    salesUnit: "kg",
    available: false,
    featured: false,
    discount: { type: "none", value: 0 },
    sortOrder: 1,
  },
  {
    _id: "p3",
    name: { ar: "لاتيه ساخن", en: "Hot Latte" },
    categoryId: "c2",
    basePrice: 55,
    salesUnit: "piece",
    available: true,
    featured: false,
    discount: { type: "none", value: 0 },
    sortOrder: 3,
  },
];

describe("dashboard resource filtering and sorting", () => {
  it("filters products by category, status, unit, featured, and discount", () => {
    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, categoryId: "c2" }).map((p) => p._id),
    ).toEqual(["p3"]);

    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, status: "inactive" }).map((p) => p._id),
    ).toEqual(["p2"]);

    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, salesUnit: "kg" }).map((p) => p._id),
    ).toEqual(["p2"]);

    expect(
      filterAndSortResources(products, "products", {
        ...DEFAULT_RESOURCE_FILTERS,
        featuredOnly: true,
        discountedOnly: true,
      }).map((p) => p._id),
    ).toEqual(["p1"]);
  });

  it("sorts products by price ascending, price descending, and default sortOrder", () => {
    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "order-asc" }).map((p) => p._id),
    ).toEqual(["p2", "p1", "p3"]);

    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "price-asc" }).map((p) => p._id),
    ).toEqual(["p3", "p1", "p2"]);

    expect(
      filterAndSortResources(products, "products", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "price-desc" }).map((p) => p._id),
    ).toEqual(["p2", "p1", "p3"]);
  });

  it("sorts products and categories by newest and oldest added date (with ObjectId fallback)", () => {
    const datedProducts: ResourceItem[] = [
      { _id: "p-old", name: { ar: "قديم", en: "Old" }, createdAt: "2026-01-10T10:00:00.000Z", sortOrder: 1 },
      { _id: "p-new", name: { ar: "جديد", en: "New" }, createdAt: "2026-05-20T15:30:00.000Z", sortOrder: 2 },
      { _id: "p-mid", name: { ar: "متوسط", en: "Mid" }, createdAt: "2026-03-01T08:00:00.000Z", sortOrder: 3 },
    ];

    expect(
      filterAndSortResources(datedProducts, "products", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "newest" }).map((p) => p._id),
    ).toEqual(["p-new", "p-mid", "p-old"]);

    expect(
      filterAndSortResources(datedProducts, "products", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "oldest" }).map((p) => p._id),
    ).toEqual(["p-old", "p-mid", "p-new"]);

    const categoriesWithObjectIdFallback: ResourceItem[] = [
      { _id: "650000000000000000000001", name: { ar: "قسم قديم", en: "Old Cat" }, visible: true, sortOrder: 2 },
      { _id: "690000000000000000000002", name: { ar: "قسم حديث", en: "New Cat" }, visible: true, sortOrder: 1 },
    ];

    expect(
      filterAndSortResources(categoriesWithObjectIdFallback, "categories", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "newest" }).map((c) => c._id),
    ).toEqual(["690000000000000000000002", "650000000000000000000001"]);

    expect(
      filterAndSortResources(categoriesWithObjectIdFallback, "categories", { ...DEFAULT_RESOURCE_FILTERS, sortBy: "oldest" }).map((c) => c._id),
    ).toEqual(["650000000000000000000001", "690000000000000000000002"]);
  });
});
