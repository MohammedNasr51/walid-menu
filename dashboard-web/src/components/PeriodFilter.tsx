import { useState } from "react";
import { LuCalendar as Calendar } from "react-icons/lu";
import {
  ARABIC_MONTHS,
  formatRangeSummary,
  formatUtcDate,
  getAvailableYears,
  getDaysAgoRange,
  getSpecificDayRange,
  getSpecificMonthRange,
  getSpecificWeekRange,
  getSpecificYearRange,
  getThisMonthRange,
  getThisWeekRange,
  getThisYearRange,
  getTodayRange,
  type CustomGranularity,
  type DateRangeValue,
  type PeriodPresetId,
} from "../dateRange";

type Props = {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  allowAll?: boolean;
  allLabel?: string;
  showLast30?: boolean;
};

export function PeriodFilter({
  value,
  onChange,
  allowAll = false,
  allLabel = "كل الفترات",
  showLast30 = false,
}: Props) {
  const now = new Date();
  const years = getAvailableYears(now);
  const todayIso = formatUtcDate(now);

  const [granularity, setGranularity] = useState<CustomGranularity>(value.granularity ?? "day");
  const [specificDay, setSpecificDay] = useState(value.from || todayIso);
  const [weekAnchor, setWeekAnchor] = useState(value.from || todayIso);
  const [selectedMonth, setSelectedMonth] = useState(
    value.from ? Number(value.from.slice(5, 7)) || (now.getUTCMonth() + 1) : now.getUTCMonth() + 1,
  );
  const [selectedYear, setSelectedYear] = useState(
    value.from ? Number(value.from.slice(0, 4)) || now.getUTCFullYear() : now.getUTCFullYear(),
  );

  const selectPreset = (preset: PeriodPresetId) => {
    if (preset === "all") {
      onChange({ preset: "all", from: "", to: "" });
    } else if (preset === "today") {
      onChange({ preset: "today", ...getTodayRange() });
    } else if (preset === "this_week") {
      onChange({ preset: "this_week", ...getThisWeekRange() });
    } else if (preset === "this_month") {
      onChange({ preset: "this_month", ...getThisMonthRange() });
    } else if (preset === "last_30") {
      onChange({ preset: "last_30", ...getDaysAgoRange(30) });
    } else if (preset === "this_year") {
      onChange({ preset: "this_year", ...getThisYearRange() });
    } else {
      applyGranularity(granularity);
    }
  };

  const applyGranularity = (nextGranularity: CustomGranularity) => {
    setGranularity(nextGranularity);
    if (nextGranularity === "day") {
      const target = specificDay || todayIso;
      setSpecificDay(target);
      onChange({ preset: "custom", granularity: "day", ...getSpecificDayRange(target) });
    } else if (nextGranularity === "week") {
      const target = weekAnchor || todayIso;
      setWeekAnchor(target);
      onChange({ preset: "custom", granularity: "week", ...getSpecificWeekRange(target) });
    } else if (nextGranularity === "month") {
      onChange({ preset: "custom", granularity: "month", ...getSpecificMonthRange(selectedYear, selectedMonth) });
    } else if (nextGranularity === "year") {
      onChange({ preset: "custom", granularity: "year", ...getSpecificYearRange(selectedYear) });
    } else {
      const fallback = value.from && value.to ? { from: value.from, to: value.to } : getDaysAgoRange(30);
      onChange({ preset: "custom", granularity: "range", ...fallback });
    }
  };

  const presets: Array<{ id: PeriodPresetId; label: string }> = [
    ...(allowAll ? [{ id: "all" as const, label: allLabel }] : []),
    { id: "today", label: "اليوم" },
    { id: "this_week", label: "هذا الأسبوع" },
    { id: "this_month", label: "هذا الشهر" },
    ...(showLast30 ? [{ id: "last_30" as const, label: "آخر 30 يومًا" }] : []),
    { id: "this_year", label: "هذه السنة" },
    { id: "custom", label: "فترة محددة" },
  ];

  return (
    <div className="period-filter">
      <div className="period-top-row">
        <div className="period-presets" role="group" aria-label="تصفية حسب الفترة الزمنية">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`period-preset-btn${value.preset === p.id ? " active" : ""}`}
              aria-pressed={value.preset === p.id}
              onClick={() => selectPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <span className="period-range-summary">
          <Calendar aria-hidden="true" />
          {formatRangeSummary(value.from, value.to, allLabel)}
        </span>
      </div>

      {value.preset === "custom" && (
        <div className="period-custom-bar">
          <label>
            نوع الفترة:
            <select
              aria-label="نوع الفترة المحددة"
              value={granularity}
              onChange={(e) => applyGranularity(e.target.value as CustomGranularity)}
            >
              <option value="day">يوم محدد</option>
              <option value="week">أسبوع محدد</option>
              <option value="month">شهر محدد</option>
              <option value="year">سنة محددة</option>
              <option value="range">نطاق مخصص (من – إلى)</option>
            </select>
          </label>

          {granularity === "day" && (
            <label>
              اختر اليوم:
              <input
                type="date"
                dir="ltr"
                value={specificDay}
                onChange={(e) => {
                  const next = e.target.value;
                  setSpecificDay(next);
                  if (next) onChange({ preset: "custom", granularity: "day", ...getSpecificDayRange(next) });
                }}
              />
            </label>
          )}

          {granularity === "week" && (
            <label>
              أي يوم داخل الأسبوع:
              <input
                type="date"
                dir="ltr"
                value={weekAnchor}
                onChange={(e) => {
                  const next = e.target.value;
                  setWeekAnchor(next);
                  if (next) onChange({ preset: "custom", granularity: "week", ...getSpecificWeekRange(next) });
                }}
              />
            </label>
          )}

          {granularity === "month" && (
            <>
              <label>
                الشهر:
                <select
                  aria-label="الشهر"
                  value={selectedMonth}
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    setSelectedMonth(m);
                    onChange({ preset: "custom", granularity: "month", ...getSpecificMonthRange(selectedYear, m) });
                  }}
                >
                  {ARABIC_MONTHS.map((label, idx) => (
                    <option key={label} value={idx + 1}>{label}</option>
                  ))}
                </select>
              </label>
              <label>
                السنة:
                <select
                  aria-label="السنة"
                  value={selectedYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setSelectedYear(y);
                    onChange({ preset: "custom", granularity: "month", ...getSpecificMonthRange(y, selectedMonth) });
                  }}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </label>
            </>
          )}

          {granularity === "year" && (
            <label>
              السنة:
              <select
                aria-label="السنة"
                value={selectedYear}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setSelectedYear(y);
                  onChange({ preset: "custom", granularity: "year", ...getSpecificYearRange(y) });
                }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          )}

          {granularity === "range" && (
            <>
              <label>
                من:
                <input
                  type="date"
                  dir="ltr"
                  value={value.from}
                  max={value.to || undefined}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    const nextTo = value.to && nextFrom > value.to ? nextFrom : (value.to || nextFrom);
                    onChange({ preset: "custom", granularity: "range", from: nextFrom, to: nextTo });
                  }}
                />
              </label>
              <label>
                إلى:
                <input
                  type="date"
                  dir="ltr"
                  value={value.to}
                  min={value.from || undefined}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    const nextFrom = value.from && nextTo < value.from ? nextTo : (value.from || nextTo);
                    onChange({ preset: "custom", granularity: "range", from: nextFrom, to: nextTo });
                  }}
                />
              </label>
            </>
          )}
        </div>
      )}
    </div>
  );
}
