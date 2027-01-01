import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LuActivity as Activity,
  LuCircleCheck as CheckCircle2,
  LuEye as Eye,
  LuLoaderCircle as LoaderCircle,
  LuMousePointerClick as MousePointerClick,
  LuShoppingBag as ShoppingBag,
  LuShoppingCart as ShoppingCart,
  LuSparkles as Sparkles,
  LuTrendingDown as TrendingDown,
  LuTrendingUp as TrendingUp,
} from "react-icons/lu";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ChartHost } from "../components/ChartHost";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { PeriodFilter } from "../components/PeriodFilter";
import { RefreshButton } from "../components/RefreshButton";
import { aggregateSeries, formatRangeSummary, getTodayRange, type DateRangeValue } from "../dateRange";
import type { AnalyticsData } from "../types";

type PerformanceHealth = {
  level: "excellent" | "good" | "needs_attention" | "insufficient";
  badge: string;
  tone: "emerald" | "teal" | "amber" | "slate";
  headline: string;
  advice: string;
  browseRate: number;
  cartRate: number;
  checkoutRate: number;
  confirmRate: number;
};

function evaluateMenuPerformance(summary: AnalyticsData["summary"]): PerformanceHealth {
  const { menuViews, productViews, addToCart, checkoutClicks, orderStarts, confirmedOrders } = summary;
  const pct = (num: number, den: number) => (den > 0 ? Math.min(100, Math.round((num / den) * 100)) : 0);

  const browseRate = pct(productViews, menuViews);
  const cartRate = pct(addToCart, menuViews);
  const checkoutRate = pct(checkoutClicks, addToCart);
  const confirmRate = pct(confirmedOrders, orderStarts);

  if (menuViews < 5 && orderStarts === 0) {
    return {
      level: "insufficient",
      badge: "بيانات غير كافية بعد",
      tone: "slate",
      headline: "لم تتجمع زيارات كافية للحكم على الأداء خلال هذه الفترة",
      advice: "شارك رابط المنيو أو رمز QR مع العملاء ثم راجع التقييم بعد زيادة التفاعل.",
      browseRate,
      cartRate,
      checkoutRate,
      confirmRate,
    };
  }

  // Score out of 100 from real funnel health
  let score = 0;
  if (browseRate >= 40) score += 25;
  else if (browseRate >= 20) score += 15;
  if (cartRate >= 15) score += 30;
  else if (cartRate >= 7) score += 18;
  if (checkoutRate >= 35) score += 25;
  else if (checkoutRate >= 15) score += 15;
  if (orderStarts === 0) score += 10;
  else if (confirmRate >= 60) score += 20;
  else if (confirmRate >= 35) score += 12;

  if (score >= 70) {
    return {
      level: "excellent",
      badge: "أداء ممتاز",
      tone: "emerald",
      headline: "أداء المنيو قوي ومعدل تحويل العملاء ممتاز في هذه الفترة",
      advice:
        orderStarts > 0 && confirmRate < 60
          ? "التفاعل قوي جدًا؛ تابع تأكيد الطلبات المعلقة في صفحة الطلبات لرفع نسبة المبيعات المؤكدة."
          : "حافظ على تحديث صور المنتجات وإضافة عروض موسمية للاستمرار في هذا النمو.",
      browseRate,
      cartRate,
      checkoutRate,
      confirmRate,
    };
  }

  if (score >= 42) {
    return {
      level: "good",
      badge: "أداء جيد",
      tone: "teal",
      headline: "أداء المنيو جيد ومستقر مع فرصة لزيادة الطلبات",
      advice:
        cartRate < 10
          ? "الزيارات جيدة لكن الإضافة للسلة متوسطة — جرّب إبراز الأصناف الأكثر طلبًا أو إضافة عرض مميز."
          : checkoutRate < 25
            ? "العملاء يضيفون للسلة لكن لا يكملون لواتساب — تأكد من وضوح الأسعار ومواعيد التوصيل."
            : "تابع تأكيد طلبات واتساب بانتظام وشارك رابط المنيو على صفحات التواصل.",
      browseRate,
      cartRate,
      checkoutRate,
      confirmRate,
    };
  }

  return {
    level: "needs_attention",
    badge: "يحتاج تحسين",
    tone: "amber",
    headline: "معدل التفاعل أو تحويل الطلبات منخفض خلال هذه الفترة",
    advice:
      browseRate < 20
        ? "معظم الزوار يفتحون المنيو دون فتح تفاصيل المنتجات — حسّن صور المنتجات والعناوين والعروض في أعلى الصفحة."
        : cartRate < 7
          ? "العملاء يتصفحون المنتجات لكن قليلًا ما يضيفون للسلة — راجع الأسعار أو أضف عرضًا جذابًا."
          : "هناك طلبات غير مؤكدة أو توقف قبل واتساب — راجع مواعيد التوصيل ورقم واتساب الطلبات.",
    browseRate,
    cartRate,
    checkoutRate,
    confirmRate,
  };
}

export function AnalyticsPage() {
  const initial = getTodayRange();
  const [period, setPeriod] = useState<DateRangeValue>({
    preset: "today",
    from: initial.from,
    to: initial.to,
  });

  const query = useQuery<AnalyticsData>({
    queryKey: ["analytics", period.from, period.to],
    queryFn: () => {
      const params = new URLSearchParams({ from: period.from, to: period.to });
      return apiRequest(`/dashboard/analytics?${params.toString()}`);
    },
  });

  const chartSeries = useMemo(
    () => aggregateSeries(query.data?.dailySeries ?? [], period.from, period.to, query.data?.hourlySeries),
    [query.data?.dailySeries, query.data?.hourlySeries, period.from, period.to],
  );

  const health = useMemo(
    () => (query.data ? evaluateMenuPerformance(query.data.summary) : null),
    [query.data],
  );

  return <>
    <PageTitle
      eyebrow="الأداء والتفاعل"
      title="تحليلات المنيو والطلبات"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => {
              const d = query.data!;
              return {
                fileName: "تقرير-التحليلات",
                title: "تقرير تحليلات المنيو والطلبات",
                subtitle: "نطاق الزيارات المحلية: المنزلة، الدقهلية والمدن المجاورة (~75 كم)",
                periodLabel: formatRangeSummary(period.from, period.to),
                kpis: [
                  { label: "زيارات المنيو المحلية", value: d.summary.menuViews.toLocaleString("ar-EG"), tone: "indigo" },
                  { label: "مشاهدات المنتجات", value: d.summary.productViews.toLocaleString("ar-EG"), tone: "teal" },
                  { label: "إضافات السلة", value: d.summary.addToCart.toLocaleString("ar-EG"), tone: "amber" },
                  { label: "نقرات زر واتساب", value: d.summary.checkoutClicks.toLocaleString("ar-EG"), tone: "indigo" },
                  { label: "بدايات الطلب المسجلة", value: d.summary.orderStarts.toLocaleString("ar-EG"), tone: "teal" },
                  { label: "الطلبات المؤكدة", value: d.summary.confirmedOrders.toLocaleString("ar-EG"), tone: "emerald" },
                ],
                tables: [
                  {
                    title: "الأصناف الأكثر طلبًا",
                    columns: [
                      { header: "المنتج" },
                      { header: "عدد الطلبات", align: "center" },
                      { header: "الطلبات المؤكدة", align: "center" },
                      { header: "إجمالي الكمية", align: "center" },
                      { header: "الكمية المؤكدة", align: "center" },
                    ],
                    rows: d.mostRequestedProducts.map((p) => [
                      p.name.ar || p.name.en,
                      p.orderCount,
                      p.confirmedOrderCount,
                      `${p.totalQuantity} ${p.salesUnit === "kg" ? "كجم" : "قطعة"}`,
                      `${p.confirmedQuantity} ${p.salesUnit === "kg" ? "كجم" : "قطعة"}`,
                    ]),
                  },
                  {
                    title: "الاهتمام بالمنتجات (المشاهدات والإضافات)",
                    columns: [
                      { header: "المنتج" },
                      { header: "مشاهدات المنتج", align: "center" },
                      { header: "إضافات السلة", align: "center" },
                    ],
                    rows: d.productInterest.map((p) => [
                      p.name.ar || p.name.en,
                      p.productViews,
                      p.addToCart,
                    ]),
                  },
                  {
                    title:
                      chartSeries.granularity === "hour"
                        ? "التسلسل بالساعة للتفاعل"
                        : chartSeries.granularity === "month"
                          ? "التسلسل الشهري للتفاعل"
                          : "التسلسل اليومي للتفاعل",
                    columns: [
                      { header: "التاريخ" },
                      { header: "زيارات المنيو", align: "center" },
                      { header: "مشاهدات المنتجات", align: "center" },
                      { header: "إضافات السلة", align: "center" },
                      { header: "نقرات واتساب", align: "center" },
                    ],
                    rows: chartSeries.points.map((pt) => [
                      pt.label,
                      pt.menuViews,
                      pt.productViews,
                      pt.addToCart,
                      pt.checkoutClicks,
                    ]),
                  },
                ],
                notes: [
                  "تقتصر أرقام الزيارات على الزوار من المنزلة، الدقهلية والمدن المجاورة (~75 كم).",
                  "نقرات زر واتساب تمثل محاولات طلب فقط؛ المبيعات المؤكدة هي الطلبات التي أكدها فريق العمل.",
                ],
              };
            }}
          />
          <RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />
        </div>
      }
    />
    <p className="orders-explain">
      النقرات على زر واتساب وبدايات الطلب تمثّل محاولات طلب فقط وليست مبيعات مؤكدة؛ المبيعات المؤكدة هي الطلبات التي أكدها فريق العمل يدويًا.
    </p>

    <PeriodFilter value={period} onChange={setPeriod} allowAll={false} showLast30 />

    {query.isFetching && !query.isLoading && (
      <div className="fetching-pill" role="status">
        <LoaderCircle className="spin-icon" aria-hidden="true" />
        <span>جارٍ تحديث التحليلات…</span>
      </div>
    )}
    {query.isLoading && <Skeleton variant="analytics" />}
    {query.isError && (
      <div className="page-error">
        {friendlyError(query.error, "تعذر تحميل التحليلات.")}
        <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <>
        {health && (
          <section className={`order-card analytics-health-card tone-${health.tone}`} aria-label="تقييم أداء المنيو">
            <div className="analytics-health-head">
              <div className="audit-actor">
                <span className={`audit-action-icon tone-${health.tone}`} aria-hidden="true">
                  {health.level === "excellent" || health.level === "good" ? (
                    <TrendingUp />
                  ) : health.level === "needs_attention" ? (
                    <TrendingDown />
                  ) : (
                    <Activity />
                  )}
                </span>
                <div>
                  <strong>{health.headline}</strong>
                  <p>{health.advice}</p>
                </div>
              </div>
              <span className={`tag-pill tone-${health.tone}`}>{health.badge}</span>
            </div>
            <div className="health-metrics-row">
              <div className="health-metric">
                <small>تصفح المنتجات / الزيارات</small>
                <b>{health.browseRate}%</b>
              </div>
              <div className="health-metric">
                <small>الإضافة للسلة / الزيارات</small>
                <b>{health.cartRate}%</b>
              </div>
              <div className="health-metric">
                <small>الوصول لواتساب / السلة</small>
                <b>{health.checkoutRate}%</b>
              </div>
              <div className="health-metric">
                <small>تأكيد الطلبات / المسجلة</small>
                <b>{query.data.summary.orderStarts > 0 ? `${health.confirmRate}%` : "—"}</b>
              </div>
            </div>
          </section>
        )}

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
              <h3>
                {chartSeries.granularity === "hour"
                  ? "حركة التفاعل بالساعة"
                  : chartSeries.granularity === "month"
                    ? "حركة التفاعل الشهرية"
                    : "حركة التفاعل اليومية"}
              </h3>
              <p className="orders-explain">
                {chartSeries.granularity === "hour"
                  ? "مقارنة الزيارات وعرض المنتجات وإضافات السلة ونقرات زر الطلب ساعة بساعة خلال اليوم."
                  : chartSeries.granularity === "month"
                    ? "مقارنة الزيارات وعرض المنتجات وإضافات السلة ونقرات زر الطلب شهرًا بشهر."
                    : "مقارنة الزيارات وعرض المنتجات وإضافات السلة ونقرات زر الطلب يومًا بيوم."}
              </p>
              {chartSeries.granularity === "hour" &&
                chartSeries.points.reduce((sum, pt) => sum + pt.menuViews, 0) < query.data.summary.menuViews && (
                <p className="orders-explain" style={{ marginTop: 4, fontSize: 12 }}>
                  ملاحظة: التوزيع بالساعة يعرض الزيارات المسجّلة منذ تفعيل التتبع بالساعة؛ الزيارات الأقدم محفوظة ضمن إجمالي اليوم.
                </p>
              )}
            </div>
            <div className="chart-legend">
              <span className="chart-legend-item"><i style={{ background: "#4c5fd5" }} /> الزيارات</span>
              <span className="chart-legend-item"><i style={{ background: "#7f47be" }} /> عرض المنتجات</span>
              <span className="chart-legend-item"><i style={{ background: "#cd914d" }} /> إضافات السلة</span>
              <span className="chart-legend-item"><i style={{ background: "#186462" }} /> نقرات الطلب</span>
            </div>
          </div>
          {chartSeries.points.length === 0 ? (
            <EmptyState
              icon={Activity}
              tone="indigo"
              compact
              title="لا توجد بيانات مسجلة خلال الفترة المختارة"
              description="ستظهر حركة التفاعل هنا تلقائيًا بمجرد زيارة العملاء للمنيو."
            />
          ) : (
            <ChartHost height={260}>
              <AreaChart
                data={chartSeries.points}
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
                <XAxis
                  dataKey="label"
                  ticks={
                    chartSeries.granularity === "hour"
                      ? ["12 ص", "2 ص", "4 ص", "6 ص", "8 ص", "10 ص", "12 م", "2 م", "4 م", "6 م", "8 م", "10 م"]
                      : undefined
                  }
                  interval={chartSeries.granularity === "hour" ? 0 : "preserveStartEnd"}
                  minTickGap={18}
                  tick={{ fontSize: 11, fill: "#5a6f6c" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7a8d89" }} axisLine={false} tickLine={false} width={34} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }} />
                <Area type="monotone" dataKey="menuViews" name="زيارات المنيو" stroke="#4c5fd5" strokeWidth={2.5} fill="url(#anViewsGrad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="productViews" name="عرض المنتجات" stroke="#7f47be" strokeWidth={2.2} fill="url(#anProdGrad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="addToCart" name="إضافات السلة" stroke="#cd914d" strokeWidth={2.2} fill="none" isAnimationActive={false} />
                <Area type="monotone" dataKey="checkoutClicks" name="نقرات زر الطلب" stroke="#186462" strokeWidth={2.2} fill="none" isAnimationActive={false} />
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
              <EmptyState
                icon={ShoppingBag}
                tone="teal"
                compact
                title="لا توجد طلبات محفوظة خلال هذه الفترة"
                description="ستظهر الأصناف الأكثر طلبًا بمجرد تسجيل طلبات جديدة."
              />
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
              <EmptyState
                icon={Sparkles}
                tone="violet"
                compact
                title="لا توجد بيانات تفاعل للمنتجات خلال هذه الفترة"
                description="ستظهر المنتجات الأكثر مشاهدة وإضافة للسلة هنا."
              />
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
