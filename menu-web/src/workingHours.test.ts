import { describe, expect, it } from "vitest";
import { evaluateWorkingHours, formatTime12h, getClosedCopy, getOpenCopy } from "./workingHours";

describe("menu workingHours", () => {
  it("evaluates open and closed windows including overnight shifts", () => {
    const overnight = {
      enabled: true,
      timezone: "UTC",
      openTime: "10:00",
      closeTime: "02:00",
      days: [0, 1, 2, 3, 4, 5, 6],
    };

    expect(evaluateWorkingHours(overnight, new Date("2026-12-06T23:00:00Z")).isOpen).toBe(true);
    expect(evaluateWorkingHours(overnight, new Date("2026-12-07T01:45:00Z")).isOpen).toBe(true);
    const closed = evaluateWorkingHours(overnight, new Date("2026-12-07T04:00:00Z"));
    expect(closed.isOpen).toBe(false);
    expect(closed.opensToday).toBe(true);
  });

  it("formats polite and excited Arabic and English copy when closed", () => {
    const status = evaluateWorkingHours(
      { enabled: true, timezone: "UTC", openTime: "09:00", closeTime: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
      new Date("2026-12-06T03:00:00Z"),
    );

    expect(formatTime12h("09:00", "ar")).toBe("9:00 ص");
    expect(formatTime12h("23:00", "en")).toBe("11:00 PM");

    const ar = getClosedCopy(status, "ar");
    expect(ar.hoursLabel).toContain("9:00 ص");
    expect(ar.nextOpenText).toContain("اليوم الساعة 9:00 ص");

    const en = getClosedCopy(status, "en");
    expect(en.hoursLabel).toContain("9:00 AM");
    expect(en.nextOpenText).toContain("Today at 9:00 AM");
  });

  it("prefers dashboard-configured custom banner and cart messages when set", () => {
    const status = evaluateWorkingHours(
      {
        enabled: true,
        timezone: "UTC",
        openTime: "09:00",
        closeTime: "23:00",
        days: [0, 1, 2, 3, 4, 5, 6],
        bannerTitle: { ar: "عنوان مخصص للبانر", en: "Custom banner title" },
        bannerMessage: { ar: "رسالة مخصصة للبانر", en: "Custom banner body" },
        cartMessage: { ar: "رسالة مخصصة للسلة", en: "Custom cart body" },
      },
      new Date("2026-12-06T03:00:00Z"),
    );

    const ar = getClosedCopy(status, "ar");
    expect(ar.headline).toBe("عنوان مخصص للبانر");
    expect(ar.body).toBe("رسالة مخصصة للبانر");
    expect(ar.cartBody).toBe("رسالة مخصصة للسلة");

    const en = getClosedCopy(status, "en");
    expect(en.headline).toBe("Custom banner title");
    expect(en.body).toBe("Custom banner body");
    expect(en.cartBody).toBe("Custom cart body");
  });

  it("uses English delivery-only fallback instead of Arabic custom text when English custom fields are blank", () => {
    const status = evaluateWorkingHours(
      {
        enabled: true,
        timezone: "Africa/Cairo",
        openTime: "09:00",
        closeTime: "23:00",
        days: [0, 1, 2, 3, 4, 5, 6],
        bannerTitle: { ar: "عنوان عربي فقط", en: "" },
        bannerMessage: { ar: "رسالة عربية فقط", en: "" },
      },
      new Date("2026-12-06T03:00:00Z"),
    );

    const en = getClosedCopy(status, "en");
    expect(en.headline).toContain("delivery");
    expect(en.headline).not.toContain("عربي");
    expect(en.body).not.toContain("عربية");
  });

  it("formats live open-until status copy in Arabic and English when open", () => {
    const status = evaluateWorkingHours(
      { enabled: true, timezone: "UTC", openTime: "09:00", closeTime: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
      new Date("2026-12-06T14:00:00Z"),
    );
    expect(status.isOpen).toBe(true);
    expect(getOpenCopy(status, "ar").pillLabel).toContain("التوصيل متاح الآن");
    expect(getOpenCopy(status, "ar").pillLabel).toContain("11:00 م");
    expect(getOpenCopy(status, "en").pillLabel).toContain("Delivery open now");
    expect(getOpenCopy(status, "en").pillLabel).toContain("11:00 PM");
  });
});
