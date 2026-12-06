import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FaWhatsapp } from "react-icons/fa6";
import { LuMinus as Minus, LuThumbsDown as ThumbsDown, LuThumbsUp as ThumbsUp, LuUser as UserIcon } from "react-icons/lu";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { ChartHost } from "../components/ChartHost";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { PeriodFilter } from "../components/PeriodFilter";
import type { DateRangeValue } from "../dateRange";
import type { FeedbackData } from "../types";

const RATING_LABELS: Record<"better" | "same" | "worse", string> = {
  better: "أعجبتهم التجربة",
  same: "تجربة جيدة",
  worse: "تحتاج تحسين",
};

const RATING_CLASS: Record<"better" | "same" | "worse", string> = {
  better: "badge-active",
  same: "badge-warn",
  worse: "badge-disabled",
};

const RATING_COLORS = {
  better: "#1b8c55",
  same: "#cd914d",
  worse: "#c93b44",
} as const;

function buildFeedbackWhatsappUrl(rawPhone: string): string {
  let digits = rawPhone.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^01[0125]\d{8}$/.test(digits)) digits = `2${digits}`;
  return digits ? `https://wa.me/${digits}` : "#";
}

export function FeedbackPage() {
  const [period, setPeriod] = useState<DateRangeValue>({ preset: "all", from: "", to: "" });
  const hasRange = Boolean(period.from || period.to);

  const query = useQuery<FeedbackData>({
    queryKey: hasRange ? ["feedback", period.from, period.to] : ["feedback"],
    queryFn: () => {
      const params = new URLSearchParams();
      if (period.from) params.set("from", period.from);
      if (period.to) params.set("to", period.to);
      const qs = params.toString();
      return apiRequest(`/dashboard/feedback${qs ? `?${qs}` : ""}`);
    },
  });

  const chartData = query.data
    ? [
        {
          key: "better",
          name: RATING_LABELS.better,
          count: query.data.counts.better,
          percent: query.data.percentages.better,
          color: RATING_COLORS.better,
        },
        {
          key: "same",
          name: RATING_LABELS.same,
          count: query.data.counts.same,
          percent: query.data.percentages.same,
          color: RATING_COLORS.same,
        },
        {
          key: "worse",
          name: RATING_LABELS.worse,
          count: query.data.counts.worse,
          percent: query.data.percentages.worse,
          color: RATING_COLORS.worse,
        },
      ]
    : [];

  return <>
    <PageTitle eyebrow="تقييم التجربة" title="آراء العملاء في المنيو الإلكتروني" />
    <p className="orders-explain">
      ملخص تقييمات العملاء لتجربة المنيو الإلكتروني. تُجمع الآراء بشكل مجهول بالكامل، ولا يظهر الاسم أو رقم الهاتف إلا إذا اختار العميل تركهما للتواصل معه بخصوص مشكلة.
    </p>

    <PeriodFilter value={period} onChange={setPeriod} allowAll allLabel="كل الفترات" />

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل آراء العملاء. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <>
        <div className="feedback-stats">
          <div className="stat">
            <div className="stat-icon tone-emerald"><ThumbsUp /></div>
            <span>أعجبتهم التجربة</span>
            <strong>{query.data.percentages.better}%</strong>
            <small>{query.data.counts.better.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-amber"><Minus /></div>
            <span>تجربة جيدة</span>
            <strong>{query.data.percentages.same}%</strong>
            <small>{query.data.counts.same.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-rose"><ThumbsDown /></div>
            <span>تحتاج تحسين</span>
            <strong>{query.data.percentages.worse}%</strong>
            <small>{query.data.counts.worse.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
          </div>
        </div>

        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>توزيع تقييمات العملاء</h3>
              <p className="orders-explain">نظرة بصرية سريعة على نسب رضا العملاء عن تجربة المنيو الإلكتروني.</p>
            </div>
            <div className="chart-legend">
              {chartData.map((entry) => (
                <span key={entry.key} className="chart-legend-item">
                  <i style={{ background: entry.color }} />
                  {entry.name} ({entry.percent}%)
                </span>
              ))}
            </div>
          </div>

          {query.data.total === 0 ? (
            <div className="table-empty">لا توجد تقييمات كافية لعرض الرسم البياني بعد.</div>
          ) : (
            <div className="feedback-charts-grid">
              <div className="donut-wrap">
                <ChartHost height={230}>
                  <PieChart>
                    <Pie
                      data={chartData.filter((item) => item.count > 0)}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={92}
                      paddingAngle={3}
                      cornerRadius={8}
                    >
                      {chartData
                        .filter((item) => item.count > 0)
                        .map((entry) => (
                          <Cell key={entry.key} fill={entry.color} stroke="none" />
                        ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${Number(value ?? 0).toLocaleString("ar-EG")} تقييم`, String(name)]}
                      wrapperStyle={{ zIndex: 10, pointerEvents: "none" }}
                      contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl", background: "#fff", whiteSpace: "nowrap", boxShadow: "0 8px 20px #0f2e2c1f" }}
                    />
                  </PieChart>
                </ChartHost>
                <div className="donut-center" aria-hidden="true">
                  <strong>{query.data.total.toLocaleString("ar-EG")}</strong>
                  <small>إجمالي التقييمات</small>
                </div>
              </div>

              <div className="bar-wrap">
                <ChartHost height={230}>
                  <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7eeec" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#4b625f" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#7a8d89" }} axisLine={false} tickLine={false} width={34} />
                    <Tooltip
                      formatter={(value) => [`${Number(value ?? 0).toLocaleString("ar-EG")} تقييم`, "العدد"]}
                      cursor={{ fill: "#f2f7f5" }}
                      contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }}
                    />
                    <Bar dataKey="count" radius={[10, 10, 4, 4]} maxBarSize={54}>
                      {chartData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartHost>
              </div>
            </div>
          )}
        </section>

        <section className="order-card">
          <h3>أحدث التعليقات ({query.data.recentComments.length})</h3>
          {query.data.recentComments.length === 0 ? (
            <div className="table-empty">لا توجد تعليقات مكتوبة بعد.</div>
          ) : (
            <div className="feedback-comments">
              {query.data.recentComments.map((item) => (
                <article key={item._id} className="feedback-comment-item">
                  <header>
                    <span className={RATING_CLASS[item.rating]}>{RATING_LABELS[item.rating]}</span>
                    <small>
                      {item.createdAt ? new Date(item.createdAt).toLocaleString("ar-EG") : ""}
                    </small>
                  </header>
                  {item.comment && <p>{item.comment}</p>}
                  {(item.contactName || item.contactPhone) && (
                    <div className="feedback-contact-bar">
                      {item.contactName && (
                        <span className="feedback-contact-chip">
                          <UserIcon aria-hidden="true" /> {item.contactName}
                        </span>
                      )}
                      {item.contactPhone && (
                        <a
                          className="feedback-contact-chip phone"
                          href={buildFeedbackWhatsappUrl(item.contactPhone)}
                          target="_blank"
                          rel="noreferrer noopener"
                          title="مراسلة عبر واتساب"
                          dir="ltr"
                        >
                          <FaWhatsapp aria-hidden="true" /> {item.contactPhone}
                        </a>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </>
    )}
  </>;
}
