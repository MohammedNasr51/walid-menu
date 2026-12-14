import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { addOfferToCart } from "../cart";
import { CartDrawer } from "./CartDrawer";
import type { Offer, Product } from "../types";

const product: Product = {
  _id: "p1", categoryId: "c1", name: { ar: "بقلاوة", en: "Baklava" },
  description: { ar: "", en: "" }, image: "/products/baklava.jpg", basePrice: 100,
  salesUnit: "kg", available: true, featured: false, tags: [], variantGroups: [], extraGroups: [],
};
const product2: Product = {
  _id: "p2", categoryId: "c1", name: { ar: "كنافة", en: "Kunafa" },
  description: { ar: "", en: "" }, image: "/products/kunafa.jpg", basePrice: 80,
  salesUnit: "piece", available: true, featured: false, tags: [], variantGroups: [], extraGroups: [],
};
const offer: Offer = {
  _id: "o1", title: { ar: "بوكس السعادة", en: "Happiness Box" },
  description: { ar: "", en: "" }, badge: { ar: "وفر 20 ج.م", en: "Save 20 EGP" },
  image: "/products/seasonal-offers.jpg",
  discount: { type: "fixed", value: 20 }, validFrom: null, validTo: null,
  sortOrder: 0, regularTotal: 130, discountAmount: 20, offerTotal: 110,
  items: [
    { productId: "p1", productName: { ar: "بقلاوة", en: "Baklava" }, salesUnit: "kg", quantity: 0.5, choices: [], choiceLabels: [], note: "", unitPrice: 100, regularLineTotal: 50, discountAmount: 10, lineTotal: 40 },
    { productId: "p2", productName: { ar: "كنافة", en: "Kunafa" }, salesUnit: "piece", quantity: 1, choices: [], choiceLabels: [], note: "", unitPrice: 80, regularLineTotal: 80, discountAmount: 10, lineTotal: 70 },
  ],
};
const line = { id: "line-1", productId: "p1", quantity: 0.5, choices: [], note: "مكسرات" };

describe("cart presentation", () => {
  it("shows a compact product image and quantity controls", () => {
    const html = renderToStaticMarkup(<CartDrawer open lines={[line]} products={[product]} language="ar" t={(value) => value?.ar || ""} whatsapp="201234567890" onChange={() => {}} onClose={() => {}} />);
    expect(html).toContain('class="cart-overlay open"');
    expect(html).toContain('src="/products/baklava.jpg"');
    expect(html).toContain("تقليل الكمية");
    expect(html).toContain("زيادة الكمية");
  });

  it("renders a packed offer as one card with the offer image and editable offer quantity stepper", () => {
    const offerLines = addOfferToCart([], offer);
    const html = renderToStaticMarkup(
      <CartDrawer
        open
        lines={offerLines}
        products={[product, product2]}
        offers={[offer]}
        language="ar"
        t={(value) => value?.ar || ""}
        whatsapp="201234567890"
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("بوكس السعادة");
    expect(html).toContain('src="/products/seasonal-offers.jpg"');
    expect(html).toContain("عدد العروض");
    expect(html).toContain("0.5 كجم بقلاوة");
    expect(html).toContain("1 قطعة كنافة");
    expect(html).toContain("زيادة الكمية");
  });

  it("shows the offer name instead of its raw ID in the styled warning banner when an offer ends", () => {
    const offerLines = addOfferToCart([], { ...offer, _id: "6b0a5e64656955425b30fc2b" });
    const html = renderToStaticMarkup(
      <CartDrawer
        open
        lines={offerLines}
        products={[product, product2]}
        offers={[]}
        language="ar"
        t={(value) => value?.ar || ""}
        whatsapp="201234567890"
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("بوكس السعادة");
    expect(html).not.toContain("6b0a5e64656955425b30fc2b");
    expect(html).toContain("cart-warning-action");
    expect(html).toContain("لم يعد متاحًا");
  });

  it("disables WhatsApp ordering with closed label without rendering an inline cart banner", () => {
    const html = renderToStaticMarkup(
      <CartDrawer
        open
        lines={[line]}
        products={[product]}
        language="ar"
        t={(value) => value?.ar || ""}
        whatsapp="201234567890"
        workingHoursStatus={{
          isOpen: false,
          enabled: true,
          openTime: "09:00",
          closeTime: "23:00",
          timezone: "Africa/Cairo",
          days: [0, 1, 2, 3, 4, 5, 6],
          nextOpenDay: 0,
          opensToday: true,
          opensTomorrow: false,
        }}
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).not.toContain("cart-closed-notice");
    expect(html).toContain("يعود التوصيل قريبًا");
    expect(html).toContain("order-add-closed");
    expect(html).toContain("disabled");
  });

  it("renders clickable product name links and required customer info inputs expanded by default when empty", () => {
    const html = renderToStaticMarkup(
      <CartDrawer
        open
        lines={[line]}
        products={[product]}
        language="ar"
        t={(value) => value?.ar || ""}
        whatsapp="201234567890"
        onChange={() => {}}
        onClose={() => {}}
        onOpenProduct={() => {}}
      />,
    );
    expect(html).toContain("cart-line-name-btn");
    expect(html).toContain("cart-customer-toggle");
    expect(html).toContain("cart-customer-box open");
    expect(html).toContain("cart-customer-status required");
    expect(html).toContain("مطلوب");
    expect(html).not.toContain("(اختياري)");
    expect(html).toContain('aria-required="true"');
    expect(html).toContain("cart-unit-price");
    expect(html).toContain("cart-line-total");
    expect(html).toContain("cart-clear-btn");
  });

  it("renders as a dedicated full-page cart route with back button and summary panel", () => {
    const html = renderToStaticMarkup(
      <CartDrawer
        open
        asPage
        lines={[line]}
        products={[product]}
        language="ar"
        t={(value) => value?.ar || ""}
        whatsapp="201234567890"
        onChange={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("cart-page");
    expect(html).toContain("subpage-back-btn");
    expect(html).toContain("cart-page-summary");
    expect(html).not.toContain("cart-overlay");
  });
});
