import { describe, expect, it } from "vitest";
import type { Product } from "./types";
import { ALL_CATEGORY_ID, filterProducts } from "./productSearch";

const item = (
  id: string,
  categoryId: string,
  ar: string,
  en: string,
  extra?: Partial<Product>,
): Product => ({
  _id: id,
  categoryId,
  name: { ar, en },
  description: { ar: "", en: "" },
  basePrice: 10,
  available: true,
  featured: false,
  tags: [],
  variantGroups: [],
  extraGroups: [],
  ...extra,
});

const products = [
  item("coffee", "drinks", "قهوة", "Coffee", { basePrice: 35, featured: false, smartBadges: ["most_ordered"] }),
  item("latte", "drinks", "لاتيه", "Latte", {
    basePrice: 60,
    featured: true,
    discount: { type: "percentage", value: 10 },
    oldPrice: 67,
    smartBadges: ["new", "most_viewed"],
  }),
  item("tea", "drinks", "شاي", "Tea", { basePrice: 20, available: false }),
  item("cake", "cakes", "كيك", "Cake", { basePrice: 90, salesUnit: "kg" }),
];

describe("menu search, filtering, and sorting", () => {
  it("shows only the selected category when the search is empty", () => {
    expect(filterProducts(products, "drinks", "").map((product) => product._id)).toEqual(["coffee", "latte", "tea"]);
  });

  it("finds a product from another category when searching", () => {
    expect(filterProducts(products, "drinks", "cake").map((product) => product._id)).toEqual(["cake"]);
  });

  it("matches Arabic names across categories", () => {
    expect(filterProducts(products, "cakes", "قهوة").map((product) => product._id)).toEqual(["coffee"]);
  });

  it("filters by availability, discount, featured, and sales unit", () => {
    expect(
      filterProducts(products, "drinks", "", { availableOnly: true }).map((p) => p._id),
    ).toEqual(["coffee", "latte"]);

    expect(
      filterProducts(products, "drinks", "", { discountedOnly: true }).map((p) => p._id),
    ).toEqual(["latte"]);

    expect(
      filterProducts(products, "drinks", "", { featuredOnly: true }).map((p) => p._id),
    ).toEqual(["latte"]);

    expect(
      filterProducts(products, "cakes", "", { salesUnit: "kg" }).map((p) => p._id),
    ).toEqual(["cake"]);

    expect(
      filterProducts(products, "drinks", "", { smartBadge: "most_ordered" }).map((p) => p._id),
    ).toEqual(["coffee"]);

    expect(
      filterProducts(products, "drinks", "", { smartBadge: "new" }).map((p) => p._id),
    ).toEqual(["latte"]);
  });

  it("sorts products by price ascending, price descending, featured first, and name", () => {
    expect(
      filterProducts(products, "drinks", "", { sortBy: "price-asc" }).map((p) => p._id),
    ).toEqual(["tea", "coffee", "latte"]);

    expect(
      filterProducts(products, "drinks", "", { sortBy: "price-desc" }).map((p) => p._id),
    ).toEqual(["latte", "coffee", "tea"]);

    expect(
      filterProducts(products, "drinks", "", { sortBy: "featured" }).map((p) => p._id),
    ).toEqual(["latte", "tea", "coffee"]);

    expect(
      filterProducts(products, "drinks", "", { sortBy: "name-asc", language: "en" }).map((p) => p._id),
    ).toEqual(["coffee", "latte", "tea"]);
  });

  it("supports ALL_CATEGORY_ID across all categories and allowedCategoryIds for parent+subcategories", () => {
    expect(filterProducts(products, ALL_CATEGORY_ID, "").map((p) => p._id)).toEqual([
      "coffee",
      "latte",
      "tea",
      "cake",
    ]);
    expect(
      filterProducts(products, "drinks", "", {
        allowedCategoryIds: new Set(["drinks", "cakes"]),
      }).map((p) => p._id),
    ).toEqual(["coffee", "latte", "tea", "cake"]);
  });
});
