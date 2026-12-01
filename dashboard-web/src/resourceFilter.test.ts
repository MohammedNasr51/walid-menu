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
});
