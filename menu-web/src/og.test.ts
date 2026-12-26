import { describe, expect, it } from "vitest";
// @ts-expect-error ESM helper shared with Vercel serverless function
import { OG_BOT_UA_REGEX, parseOgRequest, renderOgHtml, resolveOgMeta } from "../api/_og-render.js";

const sampleData = {
  branding: {
    businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
    slogan: { ar: "حليها علينا", en: "Leave the sweetness to us" },
    logo: "https://cdn.example.com/logo.png",
    coverImage: "https://cdn.example.com/menu-share-cover.webp",
    showProductImages: true,
    hero: {
      description: { ar: "أشهى الحلويات الشرقية والمشروبات الطازجة يوميًا.", en: "Fresh sweets & cafe drinks daily." },
    },
  },
  categories: [
    {
      _id: "cat-coffee",
      name: { ar: "مشروبات ساخنة", en: "Hot Coffee" },
      description: { ar: "قهوة محمصة طازجة على أصولها", en: "Freshly roasted coffee" },
    },
  ],
  products: [
    {
      _id: "prod-coffee",
      slug: "turkish-coffee",
      categoryId: "cat-coffee",
      name: { ar: "قهوة تركي", en: "Turkish Coffee" },
      description: { ar: "قهوة تركي محوجة بوش غني", en: "Rich spiced Turkish coffee" },
      image: "https://cdn.example.com/turkish-coffee.webp",
      basePrice: 45,
      salesUnit: "piece",
    },
    {
      _id: "prod-no-img",
      slug: "plain-tea",
      categoryId: "cat-coffee",
      name: { ar: "شاي بالنعناع", en: "Mint Tea" },
      description: { ar: "", en: "" },
      image: "",
      basePrice: 25,
      salesUnit: "piece",
    },
  ],
};

describe("OG social preview renderer (Vercel /api/og)", () => {
  it("renders product image, title with price, description, and canonical URL for /product/:slug", () => {
    const parsed = parseOgRequest("/product/turkish-coffee", new URLSearchParams());
    const meta = resolveOgMeta({ parsed, origin: "https://walid-menu.vercel.app", data: sampleData });
    const html = renderOgHtml(meta);

    expect(meta.type).toBe("product");
    expect(meta.image).toBe("https://cdn.example.com/turkish-coffee.webp");
    expect(meta.title).toBe("قهوة تركي — 45 ج.م. | حلواني وليد الطنطاوي");
    expect(meta.description).toBe("قهوة تركي محوجة بوش غني");
    expect(meta.url).toBe("https://walid-menu.vercel.app/product/turkish-coffee");
    expect(html).toContain('property="og:image" content="https://cdn.example.com/turkish-coffee.webp"');
    expect(html).toContain('property="og:image:secure_url" content="https://cdn.example.com/turkish-coffee.webp"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
  });

  it("supports tenant-prefixed product URLs and legacy ?product= query links", () => {
    const tenantParsed = parseOgRequest("/other-cafe/product/turkish-coffee", new URLSearchParams());
    expect(tenantParsed.tenantSlug).toBe("other-cafe");
    expect(tenantParsed.tenantPrefix).toBe("/other-cafe");
    const tenantMeta = resolveOgMeta({ parsed: tenantParsed, origin: "https://menu.example.com", data: sampleData });
    expect(tenantMeta.url).toBe("https://menu.example.com/other-cafe/product/turkish-coffee");

    const legacyParsed = parseOgRequest("/", new URLSearchParams("product=turkish-coffee"));
    const legacyMeta = resolveOgMeta({ parsed: legacyParsed, origin: "https://menu.example.com", data: sampleData });
    expect(legacyMeta.image).toBe("https://cdn.example.com/turkish-coffee.webp");
    expect(legacyMeta.url).toBe("https://menu.example.com/product/turkish-coffee");
  });

  it("uses branding.coverImage for menu shares and as fallback when a product has no photo", () => {
    const landingParsed = parseOgRequest("/", new URLSearchParams());
    const landingMeta = resolveOgMeta({ parsed: landingParsed, origin: "https://walid-menu.vercel.app", data: sampleData });
    expect(landingMeta.image).toBe("https://cdn.example.com/menu-share-cover.webp");
    expect(landingMeta.title).toBe("حلواني وليد الطنطاوي | المنيو الرقمية");

    const noImgParsed = parseOgRequest("/product/plain-tea", new URLSearchParams());
    const noImgMeta = resolveOgMeta({ parsed: noImgParsed, origin: "https://walid-menu.vercel.app", data: sampleData });
    expect(noImgMeta.image).toBe("https://cdn.example.com/menu-share-cover.webp");
    expect(noImgMeta.description).toContain("مشروبات ساخنة");
  });

  it("escapes HTML special characters safely", () => {
    const html = renderOgHtml({
      type: "product",
      siteName: 'A & "B"',
      title: '<script>alert(1)</script>',
      description: "Desc 'quoted'",
      image: "https://cdn.example.com/a.webp",
      url: "https://walid-menu.vercel.app/product/test",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("A &amp; &quot;B&quot;");
  });

  it("matches social link preview crawlers without hijacking human or in-app browsers", () => {
    expect(OG_BOT_UA_REGEX.test("WhatsApp/2.23.20.0")).toBe(true);
    expect(OG_BOT_UA_REGEX.test("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)")).toBe(true);
    expect(OG_BOT_UA_REGEX.test("Facebot")).toBe(true);
    expect(OG_BOT_UA_REGEX.test("TelegramBot (like TwitterBot)")).toBe(true);
    expect(OG_BOT_UA_REGEX.test("Twitterbot/1.0")).toBe(true);

    // Human browsers & in-app webviews MUST NOT match
    expect(
      OG_BOT_UA_REGEX.test(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 Instagram 302.0.0.23.109",
      ),
    ).toBe(false);
    expect(
      OG_BOT_UA_REGEX.test(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      ),
    ).toBe(false);
    expect(
      OG_BOT_UA_REGEX.test(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/MessengerForiOS;FBAV/430.0.0]",
      ),
    ).toBe(false);
  });
});
