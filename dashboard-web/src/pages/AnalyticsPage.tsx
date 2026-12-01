import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LuCircleCheck as CheckCircle2,
  LuEye as Eye,
  LuMousePointerClick as MousePointerClick,
  LuShoppingBag as ShoppingBag,
  LuShoppingCart as ShoppingCart,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ChartHost } from "../components/ChartHost";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { AnalyticsData } from "../types";

function shortDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("ar-EG", { day: "numeric", month: "short", timeZone: "UTC" });
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysAgoRange(days: number): { from: string; to: string } {
  const now = new Date();
  const to = formatUtcDate(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
  return { from: formatUtcDate(start), to };
}

export function AnalyticsPage() {
  const initial = daysAgoRange(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const query = useQuery<AnalyticsData>({
    queryKey: ["analytics", from, to],
    queryFn: () => {
      const params = new URLSearchParams({ from, to });
      return apiRequest(`/dashboard/analytics?${params.toString()}`);
    },
  });

  const applyPreset = (days: number) => {
    const next = daysAgoRange(days);
    setFrom(next.from);
    setTo(next.to);
  };

  return <>
    <PageTitle eyebrow="الأداء والتفاعل" title="تحليلات المنيو والطلبات" />
    <p className="orders-explain">
      النقرات على زر واتساب وبدايات الطلب تمثّل محاولات طلب فقط وليست مبيعات مؤكدة؛ المبيعات المؤكدة هي الطلبات التي أكدها فريق العمل يدويًا.
    </p>

    <div className="toolbar insights-toolbar">
      <div className="date-range-inputs">
        <label>من
          <input type="date" dir="ltr" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>إلى
          <input type="date" dir="ltr" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="preset-buttons">
        <button type="button" className="secondary small-button" onClick={() => applyPreset(7)}>آخر 7 أيام</button>
        <button type="button" className="secondary small-button" onClick={() => applyPreset(30)}>آخر 30 يومًا</button>
        <button type="button" className="secondary small-button" onClick={() => applyPreset(90)}>آخر 90 يومًا</button>
      </div>
    </div>

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        {friendlyError(query.error, "تعذر تحميل التحليلات.")}
        <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <>
        <div className="insights-stats">
          <div className="stat">
            <div className="stat-icon tone-indigo"><Eye /></div>
            <span>زيارات المنيو</span>
            <strong>{query.data.summary.menuViews.toLocaleString("ar-EG")}</strong>
            <small>مرات فتح صفحة المنيو</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-violet"><Sparkles /></div>
            <span>الاهتمام بالمنتجات</span>
            <strong>{query.data.summary.productViews.toLocaleString("ar-EG")}</strong>
            <small>مرات عرض تفاصيل المنتجات</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-amber"><ShoppingCart /></div>
            <span>إضافات السلة</span>
            <strong>{query.data.summary.addToCart.toLocaleString("ar-EG")}</strong>
            <small>مرات الإضافة إلى سلة العميل</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-sky"><MousePointerClick /></div>
            <span>نقرات زر الطلب</span>
            <strong>{query.data.summary.checkoutClicks.toLocaleString("ar-EG")}</strong>
            <small>ضغطات زر واتساب (ليست مبيعات مؤكدة)</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-teal"><ShoppingBag /></div>
            <span>بدايات الطلب المحفوظة</span>
            <strong>{query.data.summary.orderStarts.toLocaleString("ar-EG")}</strong>
            <small>طلبات مسجلة في لوحة التحكم</small>
          </div>
          <div className="stat">
            <div className="stat-icon tone-emerald"><CheckCircle2 /></div>
            <span>الطلبات المؤكدة من الموظف</span>
            <strong>{query.data.summary.confirmedOrders.toLocaleString("ar-EG")}</strong>
            <small>تم تأكيدها من فريق العمل</small>
          </div>
        </div>

        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>حركة التفاعل اليومية</h3>
              <p className="orders-explain">مقارنة الزيارات وعرض المنتجات وإضافات السلة ونقرات زر الطلب يومًا بيوم.</p>
            </div>
            <div className="chart-legend">
              <span className="chart-legend-item"><i style={{ background: "#4c5fd5" }} /> الزيارات</span>
              <span className="chart-legend-item"><i style={{ background: "#7f47be" }} /> عرض المنتجات</span>
              <span className="chart-legend-item"><i style={{ background: "#cd914d" }} /> إضافات السلة</span>
              <span className="chart-legend-item"><i style={{ background: "#186462" }} /> نقرات الطلب</span>
            </div>
          </div>
          {query.data.dailySeries.length === 0 ? (
            <div className="table-empty">لا توجد بيانات يومية مسجلة خلال الفترة المختارة.</div>
          ) : (
            <ChartHost height={260}>
              <AreaChart
                data={query.data.dailySeries.map((point) => ({ ...point, label: shortDateLabel(point.date) }))}
                margin={{ top: 10, right: 14, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="anViewsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4c5fd5" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#4c5fd5" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="anProdGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7f47be" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#7f47be" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7eeec" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5a6f6c" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7a8d89" }} axisLine={false} tickLine={false} width={34} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }} />
                <Area type="monotone" dataKey="menuViews" name="زيارات المنيو" stroke="#4c5fd5" strokeWidth={2.5} fill="url(#anViewsGrad)" />
                <Area type="monotone" dataKey="productViews" name="عرض المنتجات" stroke="#7f47be" strokeWidth={2.2} fill="url(#anProdGrad)" />
                <Area type="monotone" dataKey="addToCart" name="إضافات السلة" stroke="#cd914d" strokeWidth={2.2} fill="none" />
                <Area type="monotone" dataKey="checkoutClicks" name="نقرات زر الطلب" stroke="#186462" strokeWidth={2.2} fill="none" />
              </AreaChart>
            </ChartHost>
          )}
        </section>

        <div className="insights-grid">
          <section className="order-card">
            <h3>الأصناف الأكثر طلبًا (من الطلبات المحفوظة)</h3>
            <p className="orders-explain">
              يُحسب هذا الترتيب من الطلبات المسجلة فعليًا في النظام وليس من مجرد النقرات.
            </p>
            {query.data.mostRequestedProducts.length === 0 ? (
              <div className="table-empty">لا توجد طلبات محفوظة خلال هذه الفترة.</div>
            ) : (
              <ul className="ranking-list">
                {query.data.mostRequestedProducts.map((item) => (
                  <li key={item.productId}>
                    <div>
                      <b>{item.name.ar || item.name.en || "صنف"}</b>
                      <small>
                        الكمية الإجمالية: {item.totalQuantity} {item.salesUnit === "kg" ? "كجم" : "قطعة"}
                      </small>
                    </div>
                    <div className="staff-badges">
                      <span className="tag-pill tone-sky">{item.orderCount} طلب</span>
                      <span className="tag-pill tone-emerald">{item.confirmedOrderCount} مؤكد</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="order-card">
            <h3>المنتجات الأكثر تصفحًا وإضافة للسلة</h3>
            <p className="orders-explain">
              مؤشر اهتمام العملاء قبل إرسال الطلب (لا يُعد مبيعات مؤكدة).
            </p>
            {query.data.productInterest.length === 0 ? (
              <div className="table-empty">لا توجد بيانات تفاعل للمنتجات خلال هذه الفترة.</div>
            ) : (
              <ul className="ranking-list">
                {query.data.productInterest.map((item) => (
                  <li key={item.productId}>
                    <div>
                      <b>{item.name.ar || item.name.en || "منتج"}</b>
                    </div>
                    <div className="staff-badges">
                      <span className="tag-pill tone-indigo">{item.productViews} عرض</span>
                      <span className="tag-pill tone-amber">{item.addToCart} إضافة للسلة</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </>
    )}
  </>;
}
