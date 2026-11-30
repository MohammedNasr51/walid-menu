import { describe, expect, it } from "vitest";
import type { Product } from "./types";
import { filterProducts } from "./productSearch";

const item = (id: string, categoryId: string, ar: string, en: string): Product => ({
  _id: id, categoryId, name: { ar, en }, description: { ar: "", en: "" },
  basePrice: 10, available: true, featured: false, tags: [], variantGroups: [], extraGroups: [],
});
const products = [item("coffee", "drinks", "قهوة", "Coffee"), item("cake", "cakes", "كيك", "Cake")];

describe("menu search", () => {
  it("shows only the selected category when the search is empty", () => {
    expect(filterProducts(products, "drinks", "").map((product) => product._id)).toEqual(["coffee"]);
  });
  it("finds a product from another category when searching", () => {
    expect(filterProducts(products, "drinks", "cake").map((product) => product._id)).toEqual(["cake"]);
  });
  it("matches Arabic names across categories", () => {
    expect(filterProducts(products, "cakes", "قهوة").map((product) => product._id)).toEqual(["coffee"]);
  });
});
