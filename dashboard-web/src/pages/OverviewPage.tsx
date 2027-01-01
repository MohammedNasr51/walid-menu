import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { IconType } from "react-icons";
import {
  LuActivity as Activity,
  LuCakeSlice as CakeSlice,
  LuCheck as Check,
  LuClock as Clock,
  LuCopy as Copy,
  LuPencil as Edit3,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuLoaderCircle as LoaderCircle,
  LuPackageX as PackageX,
  LuPlus as Plus,
  LuQrCode as QrCode,
  LuShoppingBag as ShoppingBag,
  LuTag as Tag,
  LuTags as Tags,
} from "react-icons/lu";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest, publicMenuUrl } from "../api/client";
import { ChartHost } from "../components/ChartHost";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle } from "../components/PageTitle";
import { RefreshButton } from "../components/RefreshButton";
import {
  aggregateSeries,
  getDaysAgoRange,
  getThisMonthRange,
  getThisYearRange,
  getTodayRange,
} from "../dateRange";
import { canEditSection, canViewSection } from "../permissions";
import type { AnalyticsData, PageId, User } from "../types";

type Overview = {
  categories: number;
  products: number;
  unavailable: number;
  discounts: number;
  publication?: { publishedAt?: string };
};

type OverviewPeriod = "today" | "7d" | "month" | "year";

const OVERVIEW_PERIOD_LABELS: Record<OverviewPeriod, string> = {
  today: "اليوم",
  "7d": "آخر 7 أيام",
  month: "هذا الشهر",
  year: "هذه السنة",
};

function getOverviewRange(period: OverviewPeriod): { from: string; to: string } {
  if (period === "today") return getTodayRange();
  if (period === "month") return getThisMonthRange();
  if (period === "year") return getThisYearRange();
  return getDaysAgoRange(7);
}

function formatPublishedHuman(publishedAt?: string): string {
  if (!publishedAt) return "كل تعديل تحفظه يظهر فورًا على المنيو العام تلقائيًا.";
  const parsed = new Date(publishedAt);
  if (Number.isNaN(parsed.getTime())) return "المنيو محدّثة تلقائيًا مع كل تعديل.";
  const diffMs = Date.now() - parsed.getTime();
  const mins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);
  const readableDate = parsed.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
  if (mins < 2) return `تم آخر تحديث منذ لحظات (${readableDate})`;
  if (mins < 60) return `تم آخر تحديث منذ ${mins} دقيقة (${readableDate})`;
  if (hours < 24) return `تم آخر تحديث منذ ${hours} ساعة (${readableDate})`;
  if (days === 1) return `تم آخر تحديث أمس (${readableDate})`;
  if (days <= 7) return `تم آخر تحديث منذ ${days} أيام (${readableDate})`;
  return `آخر تحديث للقائمة: ${readableDate}`;
}

export function OverviewPage({
  onNavigate,
  user,
}: {
  onNavigate: (page: PageId) => void;
  user?: User;
}) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [activityPeriod, setActivityPeriod] = useState<OverviewPeriod>("7d");
  const canViewAnalytics = user ? canViewSection(user, "analytics") : true;
  const canViewOrders = user ? canViewSection(user, "orders") : true;
  const canViewCategories = user ? canViewSection(user, "categories") : true;
  const canViewProducts = user ? canViewSection(user, "products") : true;
  const canAddProduct = user ? canEditSection(user, "products") : true;
  const canViewOffers = user ? canViewSection(user, "offers") : true;
  const canViewBranding = user ? canViewSection(user, "branding") : true;
  const canViewQr = user ? canViewSection(user, "qr") : true;
  const query = useQuery<Overview>({
    queryKey: ["overview"],
    queryFn: () => apiRequest("/dashboard/overview"),
  });
  const activityRange = useMemo(() => getOverviewRange(activityPeriod), [activityPeriod]);
  const activityQuery = useQuery<AnalyticsData>({
    queryKey: activityPeriod === "7d" ? ["overview-analytics-7d"] : ["overview-analytics", activityPeriod, activityRange.from, activityRange.to],
    queryFn: () => apiRequest(`/dashboard/analytics?${new URLSearchParams(activityRange).toString()}`),
    enabled: canViewAnalytics,
  });
  const overviewLoading = query.isLoading || !query.data;
  const data = query.data;

  const catalogBreakdown = useMemo(() => {
    const availableCount = data ? Math.max(0, data.products - data.unavailable) : 0;
    const discountedAvailable = data ? Math.min(availableCount, data.discounts) : 0;
    const regularAvailable = Math.max(0, availableCount - discountedAvailable);
    return [
      { key: "regular", name: "متوفر", value: regularAvailable, color: "#186462" },
      { key: "discount", name: "عليه خصم", value: discountedAvailable, color: "#cd914d" },
      { key: "unavailable", name: "غير متوفر", value: data?.unavailable ?? 0, color: "#c93b44" },
    ];
  }, [data]);
  const activeSlices = useMemo(() => catalogBreakdown.filter((item) => item.value > 0), [catalogBreakdown]);
  const aggregatedActivity = useMemo(
    () =>
      aggregateSeries(
        activityQuery.data?.dailySeries ?? [],
        activityRange.from,
        activityRange.to,
        activityQuery.data?.hourlySeries,
      ),
    [activityQuery.data?.dailySeries, activityQuery.data?.hourlySeries, activityRange.from, activityRange.to],
  );
  const activitySeries = aggregatedActivity.points;

  return (
    <>
      <PageTitle
        eyebrow="ملخص اليوم"
        title="نظرة عامة"
        action={
          <div className="page-title-actions">
            <span className="auto-publish-pill" role="status">
              <i className="auto-publish-dot" aria-hidden="true" />
              التحديثات تُنشر تلقائيًا
            </span>
            <ExportReportMenu
              disabled={!data}
              getReport={() => ({
                fileName: "تقرير-نظرة-عامة",
                title: "التقرير التنفيذي — نظرة عامة",
                periodLabel: OVERVIEW_PERIOD_LABELS[activityPeriod],
                kpis: [
                  { label: "إجمالي الأقسام", value: (data?.categories ?? 0).toLocaleString("ar-EG"), tone: "indigo" },
                  { label: "إجمالي المنتجات", value: (data?.products ?? 0).toLocaleString("ar-EG"), tone: "teal" },
                  { label: "منتجات غير متوفرة", value: (data?.unavailable ?? 0).toLocaleString("ar-EG"), tone: "rose" },
                  { label: "خصومات فعالة", value: (data?.discounts ?? 0).toLocaleString("ar-EG"), tone: "amber" },
                ],
                tables: [
                  {
                    title: "توزيع حالة المنيو",
                    columns: [
                      { header: "الحالة" },
                      { header: "العدد", align: "center" },
                    ],
                    rows: catalogBreakdown.map((item) => [item.name, item.value]),
                  },
                  ...(canViewAnalytics
                    ? [{
                        title: `نشاط المنيو (${OVERVIEW_PERIOD_LABELS[activityPeriod]})`,
                        columns: [
                          { header: "التاريخ" },
                          { header: "زيارات المنيو", align: "center" as const },
                          { header: "إضافات السلة", align: "center" as const },
                          { header: "نقرات واتساب", align: "center" as const },
                        ],
                        rows: activitySeries.map((pt) => [
                          pt.label,
                          pt.menuViews,
                          pt.addToCart,
                          pt.checkoutClicks,
                        ]),
                      }]
                    : []),
                ],
              })}
            />
            <RefreshButton
              isFetching={query.isFetching || activityQuery.isFetching}
              onRefresh={() => {
                void query.refetch();
                if (canViewAnalytics) void activityQuery.refetch();
              }}
            />
          </div>
        }
      />
      {query.isError && (
        <div className="page-error">
          تعذر تحميل ملخص اليوم. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
        </div>
      )}
      <div className="stats">
        <Stat
          icon={Layers3}
          value={data?.categories}
          loading={overviewLoading}
          label="إجمالي الأقسام"
          tone="indigo"
          onClick={canViewCategories ? () => onNavigate("categories") : undefined}
        />
        <Stat
          icon={CakeSlice}
          value={data?.products}
          loading={overviewLoading}
          label="إجمالي المنتجات"
          tone="teal"
          onClick={canViewProducts ? () => onNavigate("products") : undefined}
        />
        <Stat
          icon={PackageX}
          value={data?.unavailable}
          loading={overviewLoading}
          label="غير متوفر"
          tone="rose"
          onClick={canViewProducts ? () => onNavigate("products") : undefined}
        />
        <Stat
          icon={Tags}
          value={data?.discounts}
          loading={overviewLoading}
          label="خصومات فعالة"
          tone="amber"
          onClick={canViewOffers ? () => onNavigate("offers") : undefined}
        />
      </div>

      <div className={`overview-charts${canViewAnalytics ? "" : " single-chart"}`}>
        {canViewAnalytics && (
        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>نشاط المنيو · {OVERVIEW_PERIOD_LABELS[activityPeriod]}</h3>
              <p className="orders-explain">
                {aggregatedActivity.granularity === "hour"
                  ? "الزيارات بالساعة وإضافات السلة ونقرات زر واتساب."
                  : aggregatedActivity.granularity === "month"
                    ? "الزيارات الشهرية وإضافات السلة ونقرات زر واتساب."
                    : "الزيارات اليومية وإضافات السلة ونقرات زر واتساب."}
              </p>
            </div>
            <div className="overview-period-tabs" role="group" aria-label="فترة نشاط المنيو">
              {(["today", "7d", "month", "year"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`period-preset-btn${activityPeriod === key ? " active" : ""}`}
                  aria-pressed={activityPeriod === key}
                  onClick={() => setActivityPeriod(key)}
                >
                  {OVERVIEW_PERIOD_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
          <div className="chart-legend" style={{ marginBottom: 8 }}>
            <span className="chart-legend-item"><i style={{ background: "#4c5fd5" }} /> الزيارات</span>
            <span className="chart-legend-item"><i style={{ background: "#cd914d" }} /> إضافات السلة</span>
            <span className="chart-legend-item"><i style={{ background: "#186462" }} /> نقرات الطلب</span>
            {activityQuery.isFetching && activityQuery.data && (
              <span className="chart-fetching-note">
                <LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ التحديث…
              </span>
            )}
          </div>
          {activityQuery.isLoading || (activityQuery.isFetching && !activityQuery.data) ? (
            <div className="chart-loading-skeleton" role="status" aria-busy="true" aria-label="جارٍ تحميل بيانات النشاط">
              <div className="chart-loading-bars" aria-hidden="true">
                <span style={{ height: "42%" }} />
                <span style={{ height: "68%" }} />
                <span style={{ height: "54%" }} />
                <span style={{ height: "84%" }} />
                <span style={{ height: "62%" }} />
                <span style={{ height: "90%" }} />
                <span style={{ height: "72%" }} />
              </div>
              <small>جارٍ تحميل بيانات النشاط…</small>
            </div>
          ) : activityQuery.isError ? (
            <div className="table-empty">
              تعذر تحميل بيانات النشاط.{" "}
              <button type="button" className="secondary small-button" style={{ marginTop: 10 }} onClick={() => activityQuery.refetch()}>
                إعادة المحاولة
              </button>
            </div>
          ) : activitySeries.length === 0 ? (
            <EmptyState
              icon={Activity}
              tone="indigo"
              compact
              title="لا توجد بيانات تفاعل خلال هذه الفترة بعد"
              description="جرّب اختيار فترة أطول أو تابع النشاط بعد زيارة العملاء للمنيو."
            />
          ) : (
            <ChartHost height={230}>
              <AreaChart data={activitySeries} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="ovViewsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4c5fd5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4c5fd5" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="ovCartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#cd914d" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#cd914d" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7eeec" />
                <XAxis
                  dataKey="label"
                  ticks={
                    aggregatedActivity.granularity === "hour"
                      ? ["12 ص", "2 ص", "4 ص", "6 ص", "8 ص", "10 ص", "12 م", "2 م", "4 م", "6 م", "8 م", "10 م"]
                      : undefined
                  }
                  interval={aggregatedActivity.granularity === "hour" ? 0 : "preserveStartEnd"}
                  minTickGap={18}
                  tick={{ fontSize: 11, fill: "#5a6f6c" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7a8d89" }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }}
                />
                <Area type="monotone" dataKey="menuViews" name="زيارات المنيو" stroke="#4c5fd5" strokeWidth={2.5} fill="url(#ovViewsGrad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="addToCart" name="إضافات السلة" stroke="#cd914d" strokeWidth={2.2} fill="url(#ovCartGrad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="checkoutClicks" name="نقرات الطلب" stroke="#186462" strokeWidth={2} fill="none" isAnimationActive={false} />
              </AreaChart>
            </ChartHost>
          )}
        </section>
        )}

        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>حالة منتجات المنيو</h3>
              <p className="orders-explain">توزيع التوفر والخصومات الحالية.</p>
            </div>
          </div>
          {overviewLoading ? (
            <div className="skeleton-donut-inline" role="status" aria-busy="true" aria-label="جارٍ تحميل توزيع المنتجات">
              <div className="skeleton skeleton-donut-ring" />
              <div className="skeleton-chip-row">
                <div className="skeleton skeleton-chip" />
                <div className="skeleton skeleton-chip" />
              </div>
            </div>
          ) : !data || data.products === 0 ? (
            <div className="table-empty">أضف منتجات لعرض التوزيع.</div>
          ) : (
            <>
              <div className="donut-wrap">
                <ChartHost height={195}>
                  <PieChart>
                    <Pie
                      data={activeSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                      cornerRadius={7}
                      isAnimationActive={false}
                    >
                      {activeSlices.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${Number(value ?? 0).toLocaleString("ar-EG")} منتج`, String(name)]}
                      wrapperStyle={{ zIndex: 10, pointerEvents: "none" }}
                      contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl", background: "#fff", whiteSpace: "nowrap", boxShadow: "0 8px 20px #0f2e2c1f" }}
                    />
                  </PieChart>
                </ChartHost>
                <div className="donut-center" aria-hidden="true">
                  <strong>{(data?.products ?? 0).toLocaleString("ar-EG")}</strong>
                  <small>منتج</small>
                </div>
              </div>
              <div className="chart-legend" style={{ justifyContent: "center" }}>
                {catalogBreakdown.map((entry) => (
                  <span key={entry.key} className="chart-legend-item">
                    <i style={{ background: entry.color }} />
                    {entry.name} ({entry.value.toLocaleString("ar-EG")})
                  </span>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <div className="panels">
        <section className="welcome">
          <div className="welcome-copy">
            <span className="welcome-live-pill">
              <i className="welcome-live-dot" aria-hidden="true" />
              المنيو شغّالة وتُحدَّث تلقائيًا مع كل تعديل
            </span>
            <h2>قائمتك الإلكترونية جاهزة لاستقبال طلبات اليوم</h2>
            <p>
              شارك رابط المنيو مع عملائك أو افتحها للتأكد من شكل المنتجات والأسعار كما تظهر لهم تمامًا.
            </p>
            <div className="welcome-meta">
              <Clock aria-hidden="true" />
              {overviewLoading ? (
                <span className="skeleton skeleton-inline-pill" aria-hidden="true" />
              ) : (
                <span>{formatPublishedHuman(data?.publication?.publishedAt)}</span>
              )}
            </div>
            <div className="welcome-actions">
              <a
                className="primary"
                target="_blank"
                rel="noreferrer"
                href={publicMenuUrl}
              >
                معاينة المنيو <ExternalLink aria-hidden="true" />
              </a>
              <button
                type="button"
                className="welcome-ghost-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(publicMenuUrl).then(() => {
                    setCopiedLink(true);
                    toast.success("تم نسخ رابط المنيو");
                    window.setTimeout(() => setCopiedLink(false), 2500);
                  }).catch(() => {
                    toast.error("تعذر نسخ الرابط");
                  });
                }}
              >
                {copiedLink ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copiedLink ? "تم نسخ الرابط" : "نسخ رابط المنيو"}
              </button>
            </div>
          </div>
          <div className="welcome-emblem" aria-hidden="true">
            <img src="/logo.png" alt="" />
          </div>
        </section>
        <section className="quick">
          <h3>إجراءات سريعة</h3>
          {canViewOrders && (
            <button type="button" onClick={() => onNavigate("orders")}>
              <span className="quick-icon tone-teal"><ShoppingBag /></span> متابعة الطلبات
            </button>
          )}
          {canAddProduct && (
            <button type="button" onClick={() => onNavigate("products")}>
              <span className="quick-icon tone-emerald"><Plus /></span> إضافة منتج جديد
            </button>
          )}
          {canViewOffers && (
            <button type="button" onClick={() => onNavigate("offers")}>
              <span className="quick-icon tone-amber"><Tag /></span> إدارة العروض
            </button>
          )}
          {canViewQr && (
            <button type="button" onClick={() => onNavigate("qr")}>
              <span className="quick-icon tone-indigo"><QrCode /></span> تحميل رمز QR
            </button>
          )}
          {canViewBranding && (
            <button type="button" onClick={() => onNavigate("branding")}>
              <span className="quick-icon tone-rose"><Edit3 /></span> تعديل الهوية
            </button>
          )}
        </section>
      </div>
    </>
  );
}

function Stat({
  icon: Icon,
  value,
  loading,
  label,
  tone,
  onClick,
}: {
  icon: IconType;
  value?: number;
  loading?: boolean;
  label: string;
  tone: "teal" | "indigo" | "rose" | "amber";
  onClick?: () => void;
}) {
  return (
    <article
      className={`stat${onClick ? " stat-interactive" : ""}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className={`stat-icon tone-${tone}`}>
        <Icon />
      </div>
      <span>{label}</span>
      {loading ? (
        <span className="skeleton skeleton-stat-value" aria-hidden="true" />
      ) : (
        <strong>{value ?? "—"}</strong>
      )}
      <small>{onClick ? "اضغط للإدارة ←" : "بيانات القائمة الحالية"}</small>
    </article>
  );
}
