import { describe, expect, it } from "vitest";
import { formatApiError, friendlyError } from "./errors";

describe("dashboard human-friendly Arabic errors", () => {
  it("translates auth, settings, and offer API errors into clear Arabic", () => {
    expect(formatApiError(401, { message: "Invalid credentials" })).toContain("البريد الإلكتروني أو كلمة المرور غير صحيحة");
    expect(formatApiError(409, { message: "Email is already in use" })).toContain("البريد الإلكتروني مستخدم بالفعل");
    expect(
      formatApiError(400, {
        message: "Invalid WhatsApp number. Enter 8 to 15 digits in international format without a leading zero.",
      }),
    ).toContain("رقم واتساب غير صحيح");
    expect(formatApiError(400, { message: "Percentage discount cannot exceed 100" })).toContain("100%");
    expect(formatApiError(400, { message: "Offer 'validFrom' cannot be in the past" })).toContain("تاريخ بداية العرض لا يمكن أن يكون في الماضي");
    expect(formatApiError(400, { message: "Offer 'validTo' cannot be in the past" })).toContain("تاريخ انتهاء العرض لا يمكن أن يكون في الماضي");
    expect(formatApiError(403, { message: "Owner permission required" })).toContain("مدير الحساب فقط");
  });

  it("translates Zod validation issues using Arabic field names", () => {
    expect(
      formatApiError(400, {
        message: "Validation failed",
        issues: [{ code: "invalid_string", validation: "email", path: ["email"], message: "Invalid email" }],
      }),
    ).toContain("بريد إلكتروني صحيح");

    expect(
      formatApiError(400, {
        message: "Validation failed",
        issues: [{ code: "too_small", minimum: 1, path: ["title", "ar"], message: "String must contain at least 1 character(s)" }],
      }),
    ).toContain("عنوان العرض بالعربية");
  });

  it("translates network fetch failures and never leaks raw English fallbacks", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toContain("تعذر الاتصال بالخادم");
    expect(friendlyError(new Error("Some unknown technical error"), "تعذر حفظ البيانات.")).toBe("تعذر حفظ البيانات.");
    expect(friendlyError(new Error("رسالة عربية واضحة"))).toBe("رسالة عربية واضحة");
  });
});
