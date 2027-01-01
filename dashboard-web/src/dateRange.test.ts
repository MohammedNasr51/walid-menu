import { describe, expect, it } from "vitest";
import {
  aggregateSeries,
  getSpecificMonthRange,
  getSpecificWeekRange,
  getSpecificYearRange,
  getThisMonthRange,
  getThisWeekRange,
  getThisYearRange,
  getTodayRange,
} from "./dateRange";

describe("dashboard dateRange helpers", () => {
  it("computes today, this week (Saturday start), this month, and this year in UTC", () => {
    // Friday 2026-12-04
    const fri = new Date("2026-12-04T15:00:00Z");
    expect(getTodayRange(fri)).toEqual({ from: "2026-12-04", to: "2026-12-04" });
    expect(getThisWeekRange(fri)).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(getThisMonthRange(fri)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(getThisYearRange(fri)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("computes specific week (Saturday–Friday), specific month (leap year Feb), and specific year", () => {
    expect(getSpecificWeekRange("2026-12-02")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(getSpecificMonthRange(2024, 2)).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(getSpecificYearRange(2025)).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("uses 24 hours for a single day, full calendar days for <= 62 days, and all 12 months for a year", () => {
    const sample = [
      { date: "2026-01-05", menuViews: 10, productViews: 4, addToCart: 2, checkoutClicks: 1 },
      { date: "2026-01-20", menuViews: 15, productViews: 6, addToCart: 3, checkoutClicks: 2 },
      { date: "2026-02-10", menuViews: 20, productViews: 8, addToCart: 4, checkoutClicks: 1 },
    ];

    const hourly = aggregateSeries(sample, "2026-01-05", "2026-01-05", [
      { hour: 14, menuViews: 7, productViews: 3, addToCart: 2, checkoutClicks: 1 },
    ]);
    expect(hourly.granularity).toBe("hour");
    expect(hourly.points).toHaveLength(24);
    expect(hourly.points[0].label).toBe("12 ص");
    expect(hourly.points[14]).toMatchObject({ label: "2 م", menuViews: 7, addToCart: 2 });

    const weekly = aggregateSeries(sample, "2026-01-03", "2026-01-09");
    expect(weekly.granularity).toBe("day");
    expect(weekly.points).toHaveLength(7);
    expect(weekly.points[2].menuViews).toBe(10);

    const monthly = aggregateSeries(sample, "2026-01-01", "2026-12-31");
    expect(monthly.granularity).toBe("month");
    expect(monthly.points).toHaveLength(12);
    expect(monthly.points[0]).toMatchObject({
      date: "2026-01",
      menuViews: 25,
      productViews: 10,
      addToCart: 5,
      checkoutClicks: 3,
    });
    expect(monthly.points[1]).toMatchObject({
      date: "2026-02",
      menuViews: 20,
    });
  });
});
