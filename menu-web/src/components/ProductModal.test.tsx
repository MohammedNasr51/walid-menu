import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductModal } from "./ProductModal";
import type { Product } from "../types";

const productWithExtras: Product = {
  _id: "prod-1",
  categoryId: "cat-1",
  name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
  description: { ar: "كنافة طازجة بالمانجو", en: "Fresh mango kunafa" },
  basePrice: 80,
  salesUnit: "piece",
  available: true,
  featured: false,
  tags: [],
  variantGroups: [
    {
      name: { ar: "الحجم", en: "Size" },
      type: "single",
      required: true,
      choices: [
        { name: { ar: "صغير", en: "Small" }, priceDelta: 0 },
        { name: { ar: "كبير", en: "Large" }, priceDelta: 25 },
      ],
    },
  ],
  extraGroups: [
    {
      name: { ar: "إضافات", en: "Extras" },
      type: "multi",
      required: false,
      choices: [
        { name: { ar: "صوص شوكولاتة", en: "Chocolate sauce" }, priceDelta: 10 },
        { name: { ar: "مكسرات", en: "Nuts" }, priceDelta: 15 },
      ],
    },
  ],
};

describe("ProductModal extras trigger", () => {
  it("renders sizes directly and collapses optional extras behind a clickable Extras toggle", () => {
    const html = renderToStaticMarkup(
      <ProductModal
        product={productWithExtras}
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(html).toContain("الحجم");
    expect(html).toContain("صغير");
    expect(html).toContain("إضافات");
    expect(html).toContain("aria-expanded=\"false\"");
    expect(html).not.toContain("صوص شوكولاتة");
  });

  it("spotlights the HD product photo with a full-photo zoom button and discount badge", () => {
    const html = renderToStaticMarkup(
      <ProductModal
        product={{ ...productWithExtras, image: "https://cdn.example.com/kunafa-hd.webp", oldPrice: 100 }}
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(html).toContain("modal-art has-photo");
    expect(html).toContain("modal-zoom-btn");
    expect(html).toContain("عرض كاملة");
    expect(html).toContain("-20%");
    expect(html).toContain("modal-unit-price");
    expect(html).toContain("modal-total-breakdown");
  });

  it("renders a top horizontal drag handle bar in modal mode and omits it in full-page mode", () => {
    const modalHtml = renderToStaticMarkup(
      <ProductModal
        product={productWithExtras}
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(modalHtml).toContain("modal-drag-handle");
    expect(modalHtml).toContain("modal-drag-pill");

    const pageHtml = renderToStaticMarkup(
      <ProductModal
        asPage
        product={productWithExtras}
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(pageHtml).toContain("product-page");
    expect(pageHtml).toContain("subpage-back-btn");
    expect(pageHtml).not.toContain('class="overlay"');
    expect(pageHtml).not.toContain("modal-drag-handle");
  });

  it("renders editable quantity controls for expanded multi-choice extras", () => {
    const withRequiredExtras: Product = {
      ...productWithExtras,
      extraGroups: [
        {
          ...productWithExtras.extraGroups[0],
          required: true,
        },
      ],
    };
    const html = renderToStaticMarkup(
      <ProductModal
        product={withRequiredExtras}
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(html).toContain("extra-choice-row");
    expect(html).toContain("extra-qty-stepper");
    expect(html).toContain("extra-qty-add");
    expect(html).toContain("صوص شوكولاتة");
    expect(html).toContain("مكسرات");
  });

  it("renders a subtle WhatsApp inquiry strip when orderingWhatsapp is configured", () => {
    const html = renderToStaticMarkup(
      <ProductModal
        product={productWithExtras}
        orderingWhatsapp="201280001553"
        language="ar"
        t={(value) => value?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(html).toContain("product-inquiry-card");
    expect(html).toContain("https://wa.me/201280001553?text=");
  });
});
