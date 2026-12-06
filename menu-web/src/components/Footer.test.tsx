import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "./Footer";
import type { MenuData } from "../types";

const baseData: MenuData = {
  tenant: {
    socialLinks: {
      facebook: "https://facebook.com/waleedsweets",
      instagram: "https://instagram.com/waleedsweets",
      tiktok: "https://tiktok.com/@waleedsweets",
      whatsapp: "https://wa.me/201280001553",
    },
  },
  branding: {
    businessName: { ar: "حلواني وليد", en: "Waleed Patisserie" },
    slogan: { ar: "", en: "" },
    primaryColor: "#186462",
    secondaryColor: "#cd914d",
    backgroundColor: "#fbf7ef",
  },
  categories: [],
  products: [],
  locations: [],
};

describe("menu footer", () => {
  it("renders configured social media links and hides empty ones", () => {
    const fullHtml = renderToStaticMarkup(
      <Footer data={baseData} language="ar" t={(v) => v?.ar || ""} />,
    );
    expect(fullHtml).toContain("https://facebook.com/waleedsweets");
    expect(fullHtml).toContain("https://instagram.com/waleedsweets");
    expect(fullHtml).toContain("https://tiktok.com/@waleedsweets");
    expect(fullHtml).toContain("https://wa.me/201280001553");

    const partialData: MenuData = {
      ...baseData,
      tenant: { socialLinks: { facebook: "https://facebook.com/only-fb", instagram: "", tiktok: "", whatsapp: "" } },
    };
    const partialHtml = renderToStaticMarkup(
      <Footer data={partialData} language="en" t={(v) => v?.en || ""} />,
    );
    expect(partialHtml).toContain("https://facebook.com/only-fb");
    expect(partialHtml).not.toContain('aria-label="Instagram"');
    expect(partialHtml).not.toContain('aria-label="TikTok"');
  });

  it("renders bilingual developer credit banner for Mohamed Nasr El Khoreby", () => {
    const arHtml = renderToStaticMarkup(
      <Footer data={baseData} language="ar" t={(v) => v?.ar || ""} />,
    );
    expect(arHtml).toContain("محمد نصر الخريبي");
    expect(arHtml).toContain("https://wa.me/201228162851");
    expect(arHtml).toContain("https://mohamed-nasr-front-end.vercel.app/");
    expect(arHtml).not.toContain("linkedin.com");
    expect(arHtml).not.toContain("github.com");
    expect(arHtml).not.toContain("mailto:");

    const enHtml = renderToStaticMarkup(
      <Footer data={baseData} language="en" t={(v) => v?.en || ""} />,
    );
    expect(enHtml).toContain("Mohamed Nasr El Khoreby");
    expect(enHtml).toContain("Want a menu like this?");
  });

  it("renders dashboard-configured footer tagline, note, and visibility toggles", () => {
    const configuredData: MenuData = {
      ...baseData,
      branding: {
        ...baseData.branding,
        footer: {
          tagline: { ar: "حلويات فاخرة منذ 1998", en: "Fine sweets since 1998" },
          note: { ar: "جميع الأسعار شاملة الضريبة", en: "All prices include VAT" },
          showLogo: false,
          showShareButton: false,
        },
      },
    };
    const html = renderToStaticMarkup(
      <Footer data={configuredData} language="ar" t={(v) => v?.ar || ""} />,
    );
    expect(html).toContain("حلويات فاخرة منذ 1998");
    expect(html).toContain("جميع الأسعار شاملة الضريبة");
    expect(html).not.toContain('class="footer-logo"');
    expect(html).toContain("محمد نصر الخريبي");
  });
});
