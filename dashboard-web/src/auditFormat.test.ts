import { describe, expect, it } from "vitest";
import { buildAuditChangeRows, formatAuditSummary, formatAuditValue } from "./auditFormat";

describe("human-readable Arabic audit formatting", () => {
  it("formats nested objects, arrays, discounts, and social links into plain Arabic with no JSON", () => {
    expect(formatAuditValue("basePrice", 120)).toBe("120 ج.م");
    expect(formatAuditValue("salesUnit", "kg")).toBe("بالكيلو");
    expect(formatAuditValue("available", false)).toBe("غير متوفر");
    expect(formatAuditValue("discount", { type: "percentage", value: 15 })).toBe("15%");
    expect(
      formatAuditValue("extraGroups", [
        {
          name: { ar: "إضافات", en: "Extras" },
          choices: [
            { name: { ar: "صوص شوكولاتة", en: "Chocolate" }, priceDelta: 10 },
            { name: { ar: "مكسرات", en: "Nuts" }, priceDelta: 15 },
          ],
        },
      ]),
    ).toBe("صوص شوكولاتة (+10 ج.م)، مكسرات (+15 ج.م)");

    expect(
      formatAuditValue("socialLinks", { facebook: "https://fb.com/a", instagram: "", tiktok: "", whatsapp: "https://wa.me/2012" }),
    ).toBe("فيسبوك، واتساب");
  });

  it("translates backend summaries into clear Arabic sentences", () => {
    expect(
      formatAuditSummary({
        _id: "1",
        createdAt: null,
        actor: { userId: "u1", name: "Owner", email: "o@test.com", role: "owner" },
        action: "update",
        entity: "product",
        entityId: "p1",
        summary: "Updated product: كنافة مانجو",
        before: null,
        after: null,
        isLegacy: false,
      }),
    ).toBe("تعديل المنتج «كنافة مانجو»");
  });

  it("builds simple change rows and hides technical IDs", () => {
    const rows = buildAuditChangeRows(
      { basePrice: 120, categoryId: "507f1f77bcf86cd799439011" },
      { basePrice: 150, categoryId: "507f1f77bcf86cd799439012" },
    );
    expect(rows).toEqual([{ key: "basePrice", label: "السعر", before: "120 ج.م", after: "150 ج.م" }]);
  });

  it("formats custom role permissions, footer settings, and staff role assignment summaries in plain Arabic", () => {
    expect(
      formatAuditValue("permissions", { orders: "edit", products: "view", branding: "none" }),
    ).toBe("الطلبات: عرض وتعديل، المنتجات: عرض فقط");

    expect(
      formatAuditValue("footer", { tagline: { ar: "حلويات طازجة", en: "Fresh" }, showLogo: false }),
    ).toContain("النص: حلويات طازجة");

    expect(
      formatAuditSummary({
        _id: "2",
        createdAt: null,
        actor: { userId: "u1", name: "Owner", email: "o@test.com", role: "owner" },
        action: "create",
        entity: "staff",
        entityId: "u2",
        summary: "Created editor account cashier@waleed.test with role كاشير الطلبات",
        before: null,
        after: null,
        isLegacy: false,
      }),
    ).toBe("إضافة حساب موظف (cashier@waleed.test) بدور «كاشير الطلبات»");

    expect(
      formatAuditSummary({
        _id: "3",
        createdAt: null,
        actor: { userId: "u1", name: "Owner", email: "o@test.com", role: "owner" },
        action: "create",
        entity: "role",
        entityId: "r1",
        summary: "Created role: كاشير الطلبات",
        before: null,
        after: null,
        isLegacy: false,
      }),
    ).toBe("إضافة الدور «كاشير الطلبات»");
  });
});
