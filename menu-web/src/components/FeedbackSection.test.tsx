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
  });
});
