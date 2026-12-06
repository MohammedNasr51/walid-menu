import { describe, expect, it } from "vitest";
import { buildMenuStructuredData } from "./seo";
import type { MenuData } from "./types";

const sampleData: MenuData = {
  tenant: {
    orderingWhatsapp: "201280001553",
    socialLinks: {
      facebook: "https://facebook.com/waleedsweets",
      instagram: "https://instagram.com/waleedsweets",
    },
    workingHours: {
      enabled: true,
      timezone: "Africa/Cairo",
      openTime: "09:00",
      closeTime: "23:00",
      days: [0, 1, 2, 3, 4, 5, 6],
    },
  },
  branding: {
    businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
    slogan: { ar: "حليها علينا", en: "Leave the sweetness to us" },
    logo: "/logo.png",
    primaryColor: "#186462",
    secondaryColor: "#cd914d",
    backgroundColor: "#fbf7ef",
  },
  categories: [
    { _id: "c1", name: { ar: "حلويات شرقية", en: "Oriental Sweets" }, description: { ar: "", en: "" } },
  ],
  products: [
    {
      _id: "p1",
      slug: "mango-kunafa",
      categoryId: "c1",
      name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
      description: { ar: "كنافة مقرمشة بالمانجو الطازج", en: "Crispy kunafa with fresh mango" },
      image: "https://pub-8d12f597aea448e7a0f0d5c6699ffdab.r2.dev/kunafa.webp",
      basePrice: 180,
      available: true,
      featured: true,
      tags: [],
      variantGroups: [],
      extraGroups: [],
    },
  ],
  locations: [
    {
      _id: "l1",
      label: { ar: "الفرع الرئيسي", en: "Main Branch" },
      address: { ar: "طنطا، شارع البحر", en: "Tanta, El Bahr St" },
      openingHours: { ar: "9 ص - 11 م", en: "9 AM - 11 PM" },
      phone: "+201280001553",
    },
  ],
};

describe("SEO structured data builder", () => {
  it("builds Bakery + Menu + OpeningHoursSpecification JSON-LD", () => {
    const ld = buildMenuStructuredData({
      data: sampleData,
      language: "ar",
      origin: "https://walid-menu.vercel.app",
      pageUrl: "https://walid-menu.vercel.app/",
    });

    const graph = ld["@graph"] as Array<Record<string, any>>;
    expect(graph).toHaveLength(1);
    expect(graph[0]["@type"]).toBe("Bakery");
    expect(graph[0].name).toBe("حلواني وليد الطنطاوي");
    expect(graph[0].openingHoursSpecification[0].opens).toBe("09:00");
    expect(graph[0].hasMenu.hasMenuSection[0].hasMenuItem[0].name).toBe("كنافة مانجو");
    expect(graph[0].hasMenu.hasMenuSection[0].hasMenuItem[0].offers.priceCurrency).toBe("EGP");
  });

  it("adds Product and BreadcrumbList schemas when a product is open", () => {
    const ld = buildMenuStructuredData({
      data: sampleData,
      language: "en",
      origin: "https://walid-menu.vercel.app",
      pageUrl: "https://walid-menu.vercel.app/?product=mango-kunafa",
      selectedProduct: sampleData.products[0],
    });

    const graph = ld["@graph"] as Array<Record<string, any>>;
    expect(graph.some((node) => node["@type"] === "Product" && node.name === "Mango Kunafa")).toBe(true);
    expect(graph.some((node) => node["@type"] === "BreadcrumbList")).toBe(true);
  });
});
