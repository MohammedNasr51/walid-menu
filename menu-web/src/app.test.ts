import { describe, expect, it } from "vitest";
import type { Product } from "./types";
import {
  buildCartPath,
  buildMenuPath,
  buildProductPath,
  DEFAULT_TENANT_SLUG,
  findProductByParam,
  getProductSlug,
  getTenantSlug,
  parseMenuRoute,
  slugifyProductName,
} from "./utils";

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

  it("parses menu, product, and cart routes without treating reserved segments as tenant slugs", () => {
    expect(getTenantSlug("/cart")).toBe(DEFAULT_TENANT_SLUG);
    expect(getTenantSlug("/product/mango-kunafa")).toBe(DEFAULT_TENANT_SLUG);
    expect(getTenantSlug("/other-shop/cart")).toBe("other-shop");

    expect(parseMenuRoute("/", "")).toEqual({ view: "menu", tenantPrefix: "" });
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

    expect(buildMenuPath("")).toBe("/");
    expect(buildCartPath("")).toBe("/cart");
    expect(buildProductPath("mango-kunafa", "/other-shop")).toBe("/other-shop/product/mango-kunafa");
  });
});
