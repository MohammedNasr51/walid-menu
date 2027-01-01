export type PeriodPresetId =
  | "all"
  | "today"
  | "this_week"
  | "this_month"
  | "last_30"
  | "this_year"
  | "custom";

export type CustomGranularity = "day" | "week" | "month" | "year" | "range";

export type DateRangeValue = {
  preset: PeriodPresetId;
  from: string;
  to: string;
  granularity?: CustomGranularity;
};

export const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
] as const;

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayRange(now = new Date()): { from: string; to: string } {
  const today = formatUtcDate(now);
  return { from: today, to: today };
}

export function getDaysAgoRange(days: number, now = new Date()): { from: string; to: string } {
  const to = formatUtcDate(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
  return { from: formatUtcDate(start), to };
}

/**
 * Current calendar week starting Saturday (standard Egypt/Arab week) through today.
 */
export function getThisWeekRange(now = new Date()): { from: string; to: string } {
  const dayOfWeek = (now.getUTCDay() + 1) % 7; // Sat=0, Sun=1, ..., Fri=6
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dayOfWeek));
  return { from: formatUtcDate(start), to: formatUtcDate(now) };
}

export function getThisMonthRange(now = new Date()): { from: string; to: string } {
  return getSpecificMonthRange(now.getUTCFullYear(), now.getUTCMonth() + 1);
}

export function getThisYearRange(now = new Date()): { from: string; to: string } {
  return getSpecificYearRange(now.getUTCFullYear());
}

export function getSpecificDayRange(isoDate: string): { from: string; to: string } {
  return { from: isoDate, to: isoDate };
}

/**
 * Full Saturday–Friday week containing anchorIsoDate.
 */
export function getSpecificWeekRange(anchorIsoDate: string): { from: string; to: string } {
  const parsed = new Date(`${anchorIsoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return getThisWeekRange();
  const dayOfWeek = (parsed.getUTCDay() + 1) % 7;
  const start = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() - dayOfWeek));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 6));
  return { from: formatUtcDate(start), to: formatUtcDate(end) };
}

export function getSpecificMonthRange(year: number, month1to12: number): { from: string; to: string } {
  const start = new Date(Date.UTC(year, month1to12 - 1, 1));
  const end = new Date(Date.UTC(year, month1to12, 0));
  return { from: formatUtcDate(start), to: formatUtcDate(end) };
}

export function getSpecificYearRange(year: number): { from: string; to: string } {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export function getAvailableYears(now = new Date()): number[] {
  const y = now.getUTCFullYear();
  return [y, y - 1, y - 2, y - 3];
}

export function formatShortArabicDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatRangeSummary(from: string, to: string, allLabel = "كل الفترات"): string {
  if (!from && !to) return allLabel;
  if (from && to && from === to) return formatShortArabicDate(from);
  if (from && to) return `من ${formatShortArabicDate(from)} إلى ${formatShortArabicDate(to)}`;
  if (from) return `من ${formatShortArabicDate(from)}`;
  return `حتى ${formatShortArabicDate(to)}`;
}

export type SeriesPoint = {
  date: string;
  menuViews: number;
  productViews: number;
  addToCart: number;
  checkoutClicks: number;
};

export type HourlySeriesPoint = {
  hour: number;
  menuViews: number;
  productViews: number;
  addToCart: number;
  checkoutClicks: number;
};

export type ChartPoint = SeriesPoint & { label: string };

export function formatArabicHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 ص";
  if (h < 12) return `${h} ص`;
  if (h === 12) return "12 م";
  return `${h - 12} م`;
}

export function aggregateSeries<T extends SeriesPoint>(
  series: T[],
  from: string,
  to: string,
  hourlySeries?: HourlySeriesPoint[],
): { granularity: "hour" | "day" | "month"; points: ChartPoint[] } {
  const fromDate = from ? new Date(`${from}T00:00:00Z`) : null;
  const toDate = to ? new Date(`${to}T00:00:00Z`) : null;
  const hasValidRange = Boolean(
    fromDate &&
      toDate &&
      !Number.isNaN(fromDate.getTime()) &&
      !Number.isNaN(toDate.getTime()) &&
      fromDate.getTime() <= toDate.getTime(),
  );
  const daySpan = hasValidRange
    ? Math.round((toDate!.getTime() - fromDate!.getTime()) / 86_400_000) + 1
    : series.length;

  // 1. Single day -> 24-hour X-axis (12 ص .. 11 م)
  if (hasValidRange && daySpan === 1) {
    const byHour = new Map<number, HourlySeriesPoint>();
    for (const point of hourlySeries ?? []) {
      const h = Number(point.hour);
      if (Number.isInteger(h) && h >= 0 && h <= 23) {
        byHour.set(h, point);
      }
    }
    const points: ChartPoint[] = Array.from({ length: 24 }, (_, hour) => {
      const found = byHour.get(hour);
      const hh = String(hour).padStart(2, "0");
      return {
        date: `${from}T${hh}:00`,
        label: formatArabicHourLabel(hour),
        menuViews: Number(found?.menuViews) || 0,
        productViews: Number(found?.productViews) || 0,
        addToCart: Number(found?.addToCart) || 0,
        checkoutClicks: Number(found?.checkoutClicks) || 0,
      };
    });
    return { granularity: "hour", points };
  }

  // 2. Year / >62 days -> Month-by-month X-axis covering every month in range
  if (daySpan > 62) {
    const byMonth = new Map<string, ChartPoint>();
    const multiYear = hasValidRange && fromDate!.getUTCFullYear() !== toDate!.getUTCFullYear();

    const buildMonthLabel = (monthKey: string) => {
      const parsed = new Date(`${monthKey}-01T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return monthKey;
      return multiYear
        ? parsed.toLocaleDateString("ar-EG", { month: "short", year: "numeric", timeZone: "UTC" })
        : parsed.toLocaleDateString("ar-EG", { month: "short", timeZone: "UTC" });
    };

    if (hasValidRange) {
      let y = fromDate!.getUTCFullYear();
      let m = fromDate!.getUTCMonth();
      const endY = toDate!.getUTCFullYear();
      const endM = toDate!.getUTCMonth();
      while (y < endY || (y === endY && m <= endM)) {
        const monthKey = `${y}-${String(m + 1).padStart(2, "0")}`;
        byMonth.set(monthKey, {
          date: monthKey,
          label: buildMonthLabel(monthKey),
          menuViews: 0,
          productViews: 0,
          addToCart: 0,
          checkoutClicks: 0,
        });
        m += 1;
        if (m >= 12) {
          m = 0;
          y += 1;
        }
      }
    }

    for (const point of series) {
      const monthKey = point.date.slice(0, 7);
      const existing = byMonth.get(monthKey) ?? {
        date: monthKey,
        label: buildMonthLabel(monthKey),
        menuViews: 0,
        productViews: 0,
        addToCart: 0,
        checkoutClicks: 0,
      };
      existing.menuViews += Number(point.menuViews) || 0;
      existing.productViews += Number(point.productViews) || 0;
      existing.addToCart += Number(point.addToCart) || 0;
      existing.checkoutClicks += Number(point.checkoutClicks) || 0;
      byMonth.set(monthKey, existing);
    }

    return {
      granularity: "month",
      points: Array.from(byMonth.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  // 3. Week (2..10 days) or Month (11..62 days) -> Day-by-day X-axis covering every day in range
  const isWeekSpan = daySpan <= 10;
  const formatDayLabel = (iso: string) => {
    const parsed = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return iso;
    if (isWeekSpan) {
      return parsed.toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" });
    }
    return parsed.toLocaleDateString("ar-EG", { day: "numeric", month: "short", timeZone: "UTC" });
  };

  if (hasValidRange) {
    const byDate = new Map<string, T>();
    for (const point of series) byDate.set(point.date, point);

    const points: ChartPoint[] = [];
    const cursor = new Date(fromDate!.getTime());
    while (cursor.getTime() <= toDate!.getTime()) {
      const iso = formatUtcDate(cursor);
      const found = byDate.get(iso);
      points.push({
        date: iso,
        label: formatDayLabel(iso),
        menuViews: Number(found?.menuViews) || 0,
        productViews: Number(found?.productViews) || 0,
        addToCart: Number(found?.addToCart) || 0,
        checkoutClicks: Number(found?.checkoutClicks) || 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return { granularity: "day", points };
  }

  return {
    granularity: "day",
    points: series.map((point) => ({
      ...point,
      label: formatDayLabel(point.date),
    })),
  };
}
