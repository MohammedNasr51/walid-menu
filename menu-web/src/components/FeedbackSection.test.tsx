import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FeedbackSection } from "./FeedbackSection";

describe("menu feedback", () => {
  it("offers the e-menu experience question in both languages", () => {
    const english = renderToStaticMarkup(<FeedbackSection language="en" />);
    const arabic = renderToStaticMarkup(<FeedbackSection language="ar" />);
    expect(english).toContain("experience of this e-menu");
    expect(english).toContain("Liked it");
    expect(english).toContain("Okay");
    expect(english).toContain("Needs work");
    expect(english).toContain("Phone number (optional)");
    expect(arabic).toContain("تجربة المنيو الإلكتروني");
    expect(arabic).toContain("الاسم (اختياري)");
    expect(arabic).toContain("رقم الهاتف (اختياري)");
    expect(arabic).toContain("maxLength=\"500\"");
    expect(english).toContain("I agree to display my comment and rating publicly");
    expect(arabic).toContain("أوافق على عرض تعليقي وتقييمي علنًا");
    expect(english).toContain("type=\"checkbox\"");
    expect(english).toContain("checked");
    expect(english).not.toContain("type=\"checkbox\" disabled");
    expect(english).not.toContain("disabled=\"\" checked");
    expect(english).not.toContain("checked=\"\" disabled");
  });

  it("renders approved public reviews in a swipeable infinite marquee when 2+ reviews exist", () => {
    const html = renderToStaticMarkup(
      <FeedbackSection
        language="ar"
        reviews={[
          { _id: "r1", rating: "better", comment: "كنافة ممتازة جدًا", name: "أحمد", locale: "ar", createdAt: "2026-12-01T10:00:00Z" },
          { _id: "r2", rating: "better", comment: "خدمة سريعة وتغليف رائع", name: "سارة", locale: "ar", createdAt: "2026-12-02T10:00:00Z" },
        ]}
      />,
    );
    expect(html).toContain("guest-stories-marquee is-infinite");
    expect(html).toContain("كنافة ممتازة جدًا");
    expect(html).toContain("خدمة سريعة وتغليف رائع");
    expect(html).toContain("aria-hidden=\"true\"");
    expect(html).toContain("guest-stories-nav");
    expect(html).toContain("guest-stories-pause");
    expect(html).toContain("إيقاف حركة آراء العملاء");
  });

  it("shows a read-more button only for long public reviews", () => {
    const longComment = "تجربة رائعة جدًا والحلويات طازجة وممتازة ".repeat(6);
    const html = renderToStaticMarkup(
      <FeedbackSection
        language="ar"
        reviews={[
          { _id: "r1", rating: "better", comment: longComment, name: "أحمد", locale: "ar", createdAt: "2026-12-01T10:00:00Z" },
        ]}
      />,
    );
    expect(html).toContain("guest-story-more");
    expect(html).toContain("اقرأ المزيد");
  });
});
