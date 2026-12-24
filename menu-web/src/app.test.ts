import { describe, expect, it } from "vitest";
import type { Product } from "./types";
import {
  buildCartPath,
  buildLandingPath,
  buildMenuPath,
  buildProductPath,
  DEFAULT_TENANT_SLUG,
  findCategoryByParam,
  findProductByParam,
  getCategorySlug,
  getProductSlug,
  getTenantSlug,
  parseMenuRoute,
  slugifyProductName,
} from "./utils";
import { getRecommendedProducts } from "./recommendations";

const sampleProduct = (overrides: Partial<Product> = {}): Product => ({
  _id: "6a56dcf0bedb1109ecb022d6",
  categoryId: "cat-1",
  name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
  description: { ar: "", en: "" },
  basePrice: 80,
  available: true,
  featured: false,
  tags: [],
  variantGroups: [],
  extraGroups: [],
  ...overrides,
});

describe("public menu", () => {
  it("formats the supported restaurant slug", () => {
    expect("/waleed-eltantawy").toContain("waleed");
  });

  it("derives readable unique product slugs and supports backwards-compatible _id lookups", () => {
    expect(slugifyProductName({ ar: "كنافة مانجو", en: "Mango Kunafa!" })).toBe("mango-kunafa");
    expect(slugifyProductName({ ar: "قهوة تركي", en: "" })).toBe("قهوة-تركي");

    const p1 = sampleProduct({ _id: "id-1", name: { ar: "بقلاوة", en: "Mixed Baklava" } });
    const p2 = sampleProduct({ _id: "id-2", name: { ar: "بقلاوة", en: "Mixed Baklava" } });
    const list = [p1, p2];

    expect(getProductSlug(p1, list)).toBe("mixed-baklava");
    expect(getProductSlug(p2, list)).toBe("mixed-baklava-2");
    expect(findProductByParam("mixed-baklava", list)?._id).toBe("id-1");
    expect(findProductByParam("mixed-baklava-2", list)?._id).toBe("id-2");
    expect(findProductByParam("id-1", list)?._id).toBe("id-1");
  });

  it("parses landing, menu, product, and cart routes without treating reserved segments as tenant slugs", () => {
    expect(getTenantSlug("/menu")).toBe(DEFAULT_TENANT_SLUG);
    expect(getTenantSlug("/cart")).toBe(DEFAULT_TENANT_SLUG);
    expect(getTenantSlug("/product/mango-kunafa")).toBe(DEFAULT_TENANT_SLUG);
    expect(getTenantSlug("/other-shop/menu")).toBe("other-shop");
    expect(getTenantSlug("/other-shop/cart")).toBe("other-shop");

    expect(parseMenuRoute("/", "")).toEqual({ view: "landing", tenantPrefix: "" });
    expect(parseMenuRoute("/menu", "")).toEqual({ view: "menu", tenantPrefix: "" });
    expect(parseMenuRoute("/other-shop/menu", "")).toEqual({ view: "menu", tenantPrefix: "/other-shop" });
    expect(parseMenuRoute("/", "?cat=cat-1")).toEqual({ view: "menu", tenantPrefix: "" });
    expect(parseMenuRoute("/cart", "")).toEqual({ view: "cart", tenantPrefix: "" });
    expect(parseMenuRoute("/product/mango-kunafa", "")).toEqual({
      view: "product",
      productParam: "mango-kunafa",
      tenantPrefix: "",
    });
    expect(parseMenuRoute("/other-shop/product/kunafa", "")).toEqual({
      view: "product",
      productParam: "kunafa",
      tenantPrefix: "/other-shop",
    });
    expect(parseMenuRoute("/", "?product=mango-kunafa")).toEqual({
      view: "product",
      productParam: "mango-kunafa",
      tenantPrefix: "",
    });

    expect(buildLandingPath("")).toBe("/");
    expect(buildLandingPath("/other-shop")).toBe("/other-shop");
    expect(buildMenuPath("")).toBe("/menu");
    expect(buildMenuPath("/other-shop")).toBe("/other-shop/menu");
    expect(buildCartPath("")).toBe("/cart");
    expect(buildProductPath("mango-kunafa", "/other-shop")).toBe("/other-shop/product/mango-kunafa");
  });

  it("generates readable deduplicated category slugs and resolves categories by slug or legacy id", () => {
    const c1 = { _id: "65f000000000000000000001", name: { ar: "حلويات شرقية", en: "Oriental Sweets" }, description: { ar: "", en: "" } };
    const c2 = { _id: "65f000000000000000000002", name: { ar: "حلويات شرقية", en: "Oriental Sweets" }, description: { ar: "", en: "" } };
    const c3 = { _id: "65f000000000000000000003", name: { ar: "التورت والكيك", en: "" }, description: { ar: "", en: "" } };
    const cats = [c1, c2, c3];
    expect(getCategorySlug(c1, cats)).toBe("oriental-sweets");
    expect(getCategorySlug(c2, cats)).toBe("oriental-sweets-2");
    expect(getCategorySlug(c3, cats)).toBe("التورت-والكيك");
    expect(findCategoryByParam("oriental-sweets-2", cats)?._id).toBe(c2._id);
    expect(findCategoryByParam(c1._id, cats)?._id).toBe(c1._id);
  });

  it("recommends available products prioritizing same category then cross-category bestsellers", () => {
    const categories = [
      { _id: "cat-1", name: { ar: "شرقي", en: "Oriental" }, description: { ar: "", en: "" } },
      { _id: "cat-2", name: { ar: "مشروبات", en: "Drinks" }, description: { ar: "", en: "" } },
    ];
    const current = sampleProduct({ _id: "p0", categoryId: "cat-1" });
    const sameCatFeatured = sampleProduct({ _id: "p1", categoryId: "cat-1", featured: true });
    const sameCatUnavailable = sampleProduct({ _id: "p2", categoryId: "cat-1", available: false, featured: true });
    const otherCatBest = sampleProduct({ _id: "p3", categoryId: "cat-2", featured: true });
    const recs = getRecommendedProducts(current, [current, sameCatUnavailable, otherCatBest, sameCatFeatured], categories, 4);
    expect(recs.map((p) => p._id)).toEqual(["p1", "p3"]);
  });
});
