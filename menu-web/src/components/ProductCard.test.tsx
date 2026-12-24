import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductCard } from "./ProductCard";
import { ProductModal } from "./ProductModal";
import { ClosedFloatingBadge } from "./ClosedFloatingBadge";
import { getClosedCopy } from "../workingHours";
import type { Product } from "../types";

const sampleProduct: Product = {
  _id: "prod-1",
  categoryId: "cat-1",
  name: { ar: "كنافة بالقشطة", en: "Cream Kunafa" },
  description: { ar: "كنافة طازجة محشوة قشطة", en: "Fresh kunafa with clotted cream" },
  image: "https://cdn.example.com/kunafa.webp",
  basePrice: 120,
  oldPrice: 150,
  discount: { type: "percentage", value: 20 },
  salesUnit: "piece",
  available: false,
  featured: true,
  tags: [{ ar: "طازج يوميًا", en: "Daily fresh" }],
  smartBadges: ["most_ordered", "most_viewed", "new"],
  variantGroups: [],
  extraGroups: [],
};

describe("Product image toggle & closed floating sign", () => {
  it("hides the product-art container and keeps discount and availability inline when showImage is false", () => {
    const html = renderToStaticMarkup(
      <ProductCard
        product={sampleProduct}
        language="ar"
        t={(v) => v?.ar || ""}
        showImage={false}
        onOpen={() => {}}
      />,
    );
    expect(html).not.toContain('class="product-art"');
    expect(html).toContain("no-image");
    expect(html).toContain("inline-discount-badge");
    expect(html).toContain("-20%");
    expect(html).toContain("inline-unavailable-badge");
  });

  it("hides modal-art completely when ProductModal has showImage={false}", () => {
    const html = renderToStaticMarkup(
      <ProductModal
        product={sampleProduct}
        showImage={false}
        language="ar"
        t={(v) => v?.ar || ""}
        onClose={() => {}}
        onAdd={() => {}}
      />,
    );
    expect(html).not.toContain("modal-art");
    expect(html).toContain("modal-no-image");
    expect(html).toContain("modal-inline-badges");
    expect(html).toContain("-20%");
  });

  it("renders the floating closed-now shop sign", () => {
    const closedCopy = getClosedCopy(
      {
        isOpen: false,
        enabled: true,
        openTime: "09:00",
        closeTime: "23:00",
        timezone: "Africa/Cairo",
        days: [0, 1, 2, 3, 4, 5, 6],
        nextOpenDay: 0,
        opensToday: true,
        opensTomorrow: false,
      },
      "ar",
    );
    const html = renderToStaticMarkup(<ClosedFloatingBadge closedCopy={closedCopy} language="ar" />);
    expect(html).toContain("closed-floating");
    expect(html).toContain("closed-nav-pill");
    expect(html).toContain("التوصيل متوقف حاليًا");
  });

  it("renders favorite heart button and quick-add / inline stepper for simple available items", () => {
    const simpleProduct: Product = { ...sampleProduct, available: true };
    const htmlAdd = renderToStaticMarkup(
      <ProductCard
        product={simpleProduct}
        language="ar"
        t={(v) => v?.ar || ""}
        isFavorite
        onToggleFavorite={() => {}}
        cartQuantity={0}
        onQuickAdd={() => {}}
        onQuickChangeQty={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(htmlAdd).toContain("product-fav-btn active");
    expect(htmlAdd).toContain("card-quick-add");

    const htmlStepper = renderToStaticMarkup(
      <ProductCard
        product={simpleProduct}
        language="ar"
        t={(v) => v?.ar || ""}
        cartQuantity={2}
        onQuickAdd={() => {}}
        onQuickChangeQty={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(htmlStepper).toContain("card-qty-stepper");
    expect(htmlStepper).toContain(">2<");

    // Products with required variants show a clear "اختر / Select" pill instead of a cryptic arrow
    const sizedProduct: Product = {
      ...sampleProduct,
      available: true,
      variantGroups: [
        {
          name: { ar: "الحجم", en: "Size" },
          type: "single",
          required: true,
          choices: [{ name: { ar: "كبير", en: "Large" }, priceDelta: 20 }],
        },
      ],
    };
    const htmlChoose = renderToStaticMarkup(
      <ProductCard
        product={sizedProduct}
        language="ar"
        t={(v) => v?.ar || ""}
        onQuickAdd={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(htmlChoose).toContain("card-choose-pill");
    expect(htmlChoose).toContain("اختر الحجم");
    expect(htmlChoose).toContain("يبدأ من");
    expect(htmlChoose).not.toContain("card-quick-add");
  });
});
