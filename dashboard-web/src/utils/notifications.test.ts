import { describe, expect, it } from "vitest";
import { formatRelativeArabicTime } from "./notifications";

describe("dashboard notification helpers", () => {
  it("formats recent timestamps in natural Arabic relative time", () => {
    const now = new Date("2026-12-30T10:00:00.000Z").getTime();
    expect(formatRelativeArabicTime("2026-12-30T09:59:40.000Z", now)).toBe("الآن");
    expect(formatRelativeArabicTime("2026-12-30T09:59:00.000Z", now)).toBe("منذ دقيقة");
    expect(formatRelativeArabicTime("2026-12-30T09:55:00.000Z", now)).toBe("منذ 5 دقائق");
    expect(formatRelativeArabicTime("2026-12-30T08:00:00.000Z", now)).toBe("منذ ساعتين");
    expect(formatRelativeArabicTime("2026-12-29T10:00:00.000Z", now)).toBe("أمس");
  });
});
