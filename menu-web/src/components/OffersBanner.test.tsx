import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { OffersBanner } from "./OffersBanner";
import type { Offer } from "../types";

const offer: Offer = {
  _id: "offer-1", title: { ar: "عرض الصباح", en: "Morning offer" },
  description: { ar: "وفر في طلبك", en: "Save on your order" },
  badge: { ar: "وفر 25", en: "Save 25" }, image: "/offer.jpg",
  discount: { type: "fixed", value: 25 }, validFrom: null, validTo: null,
  sortOrder: 0, regularTotal: 200, discountAmount: 25, offerTotal: 175,
  items: [{ productId: "p1", productName: { ar: "بقلاوة", en: "Baklava" }, salesUnit: "kg",
    quantity: 0.5, choices: [], choiceLabels: [], note: "", unitPrice: 200,
    regularLineTotal: 100, discountAmount: 12.5, lineTotal: 87.5 }],
};

describe("public offers banner", () => {
  it("shows the active offer, its items, discounted total and cart action", () => {
    const html = renderToStaticMarkup(<OffersBanner offers={[offer]} language="en" t={(value) => value?.en || ""} onChoose={() => {}} />);
    expect(html).toContain("Morning offer");
    expect(html).toContain("Baklava");
    expect(html).toContain("Add offer to cart");
    expect(html).toContain("175");
    expect(html).toContain('src="/offer.jpg"');
    expect(html).toContain("offer-zoom-btn");
    expect(html).toContain("Full photo");
  });

  it("renders a Swiper slider with navigation controls when multiple offers exist", () => {
    const second: Offer = { ...offer, _id: "offer-2", title: { ar: "عرض المساء", en: "Evening offer" } };
    const html = renderToStaticMarkup(
      <OffersBanner offers={[offer, second]} language="ar" t={(value) => value?.ar || ""} onChoose={() => {}} />,
    );
    expect(html).toContain("offers-swiper");
    expect(html).toContain("swiper-slide");
    expect(html).toContain("عرض الصباح");
    expect(html).toContain("عرض المساء");
    expect(html).toContain("1 / 2");
    expect(html).toContain("offer-autoplay-btn");
    expect(html).toContain("إيقاف العرض التلقائي");
  });

  it("renders an inline quantity stepper when the offer is already in the cart", () => {
    const html = renderToStaticMarkup(
      <OffersBanner
        offers={[offer]}
        language="ar"
        t={(value) => value?.ar || ""}
        onChoose={() => {}}
        offerQuantities={new Map([["offer-1", 2]])}
        onChangeQty={() => {}}
      />,
    );
    expect(html).toContain("offer-qty-stepper");
    expect(html).toContain(">2<");
    expect(html).not.toContain("أضف العرض للسلة");
  });

  it("combines the offer badge text and limited-time tag into a single overhanging promo badge without displaying countdown time", () => {
    const timedOffer: Offer = {
      ...offer,
      badge: { ar: "وفر 15%", en: "Save 15%" },
      validTo: new Date(Date.now() + 3 * 3600_000).toISOString(),
    };
    const arHtml = renderToStaticMarkup(
      <OffersBanner offers={[timedOffer]} language="ar" t={(value) => value?.ar || ""} onChoose={() => {}} />,
    );
    expect(arHtml).toContain("offer-promo-badge");
    expect(arHtml).toContain("وفر 15%");
    expect(arHtml).toContain("لفترة محدودة");
    expect(arHtml).not.toContain("ينتهي خلال");
    expect(arHtml).not.toContain("offer-eyebrow");

    const enHtml = renderToStaticMarkup(
      <OffersBanner offers={[timedOffer]} language="en" t={(value) => value?.en || ""} onChoose={() => {}} />,
    );
    expect(enHtml).toContain("Save 15%");
    expect(enHtml).toContain("Limited time");
  });
});
