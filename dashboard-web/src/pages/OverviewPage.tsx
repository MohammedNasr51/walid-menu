import { useState } from "react";
import type { IconType } from "react-icons";
import {
  LuCakeSlice as CakeSlice,
  LuCheck as Check,
  LuClock as Clock,
  LuCopy as Copy,
  LuPencil as Edit3,
  LuExternalLink as ExternalLink,
  LuLayers as Layers3,
  LuPackageX as PackageX,
  LuPlus as Plus,
  LuQrCode as QrCode,
  LuTags as Tags,
  LuCloudUpload as UploadCloud,
} from "react-icons/lu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest, publicMenuUrl } from "../api/client";
import { ChartHost } from "../components/ChartHost";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { AnalyticsData, PageId } from "../types";

type Overview = {
  categories: number;
  products: number;
  unavailable: number;
  discounts: number;
  publication?: { publishedAt?: string };
};

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function last7DaysParams(): string {
  const now = new Date();
  const to = formatUtcDate(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6));
  return new URLSearchParams({ from: formatUtcDate(start), to }).toString();
}

function shortDayLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("ar-EG", { day: "numeric", month: "short", timeZone: "UTC" });
}

function formatPublishedHuman(publishedAt?: string): string {
  if (!publishedAt) return "لم يتم نشر التحديثات بعد — اضغط «نشر التغييرات» لتفعيل القائمة.";
  const parsed = new Date(publishedAt);
  if (Number.isNaN(parsed.getTime())) return "المنيو منشورة ومحدّثة.";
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
}: {
  onNavigate: (page: PageId) => void;
}) {
  const queryClient = useQueryClient();
  const [copiedLink, setCopiedLink] = useState(false);
  const query = useQuery<Overview>({
    queryKey: ["overview"],
    queryFn: () => apiRequest("/dashboard/overview"),
  });
  const activityQuery = useQuery<AnalyticsData>({
    queryKey: ["overview-analytics-7d"],
    queryFn: () => apiRequest(`/dashboard/analytics?${last7DaysParams()}`),
  });
  const publish = useMutation({
    mutationFn: () =>
      apiRequest("/dashboard/publication/publish", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["overview"] }),
  });
  if (query.isLoading || !query.data) return <Skeleton />;
  const data = query.data;

  const availableCount = Math.max(0, data.products - data.unavailable);
  const discountedAvailable = Math.min(availableCount, data.discounts);
  const regularAvailable = Math.max(0, availableCount - discountedAvailable);
  const catalogBreakdown = [
    { key: "regular", name: "متوفر", value: regularAvailable, color: "#186462" },
    { key: "discount", name: "عليه خصم", value: discountedAvailable, color: "#cd914d" },
    { key: "unavailable", name: "غير متوفر", value: data.unavailable, color: "#c93b44" },
  ];
  const activeSlices = catalogBreakdown.filter((item) => item.value > 0);
  const activitySeries = (activityQuery.data?.dailySeries ?? []).map((point) => ({
    ...point,
    label: shortDayLabel(point.date),
  }));

  return (
    <>
      <PageTitle
        eyebrow="ملخص اليوم"
        title="نظرة عامة"
        action={
          <button
            className="primary"
            disabled={publish.isPending}
            onClick={() => publish.mutate()}
          >
            <UploadCloud />{" "}
            {publish.isPending ? "جاري النشر…" : "نشر التغييرات"}
          </button>
        }
      />
      {publish.isSuccess && (
        <div className="status-message success">تم نشر المنيو بنجاح.</div>
      )}
      {publish.isError && (
        <div className="status-message error">
          تعذر نشر المنيو. حاول مرة أخرى.
        </div>
      )}
      <div className="stats">
        <Stat icon={Layers3} value={data.categories} label="إجمالي الأقسام" tone="indigo" />
        <Stat icon={CakeSlice} value={data.products} label="إجمالي المنتجات" tone="teal" />
        <Stat icon={PackageX} value={data.unavailable} label="غير متوفر" tone="rose" />
        <Stat icon={Tags} value={data.discounts} label="خصومات فعالة" tone="amber" />
      </div>

      <div className="overview-charts">
        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>نشاط المنيو خلال آخر 7 أيام</h3>
              <p className="orders-explain">الزيارات اليومية وإضافات السلة ونقرات زر واتساب.</p>
            </div>
            <div className="chart-legend">
              <span className="chart-legend-item"><i style={{ background: "#4c5fd5" }} /> الزيارات</span>
              <span className="chart-legend-item"><i style={{ background: "#cd914d" }} /> إضافات السلة</span>
              <span className="chart-legend-item"><i style={{ background: "#186462" }} /> نقرات الطلب</span>
            </div>
          </div>
          {activitySeries.length === 0 ? (
            <div className="table-empty">لا توجد بيانات تفاعل خلال آخر 7 أيام بعد.</div>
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
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5a6f6c" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7a8d89" }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }}
                />
                <Area type="monotone" dataKey="menuViews" name="زيارات المنيو" stroke="#4c5fd5" strokeWidth={2.5} fill="url(#ovViewsGrad)" />
                <Area type="monotone" dataKey="addToCart" name="إضافات السلة" stroke="#cd914d" strokeWidth={2.2} fill="url(#ovCartGrad)" />
                <Area type="monotone" dataKey="checkoutClicks" name="نقرات الطلب" stroke="#186462" strokeWidth={2} fill="none" />
              </AreaChart>
            </ChartHost>
          )}
        </section>

        <section className="order-card chart-card">
          <div className="chart-head">
            <div>
              <h3>حالة منتجات المنيو</h3>
              <p className="orders-explain">توزيع التوفر والخصومات الحالية.</p>
            </div>
          </div>
          {data.products === 0 ? (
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
                    >
                      {activeSlices.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${Number(value ?? 0).toLocaleString("ar-EG")} منتج`, String(name)]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #dde7e4", direction: "rtl" }}
                    />
                  </PieChart>
                </ChartHost>
                <div className="donut-center" aria-hidden="true">
                  <strong>{data.products.toLocaleString("ar-EG")}</strong>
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
              <i className={`welcome-live-dot ${data.publication?.publishedAt ? "" : "idle"}`} aria-hidden="true" />
              {data.publication?.publishedAt ? "المنيو شغّالة ومتاحة لعملائك الآن" : "المنيو بانتظار أول نشر"}
            </span>
            <h2>قائمتك الإلكترونية جاهزة لاستقبال طلبات اليوم</h2>
            <p>
              شارك رابط المنيو مع عملائك أو افتحها للتأكد من شكل المنتجات والأسعار كما تظهر لهم تمامًا.
            </p>
            <div className="welcome-meta">
              <Clock aria-hidden="true" />
              <span>{formatPublishedHuman(data.publication?.publishedAt)}</span>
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
                    window.setTimeout(() => setCopiedLink(false), 2500);
                  }).catch(() => {});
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
          <button onClick={() => onNavigate("products")}>
            <span className="quick-icon tone-emerald"><Plus /></span> إضافة منتج جديد
          </button>
          <button onClick={() => onNavigate("branding")}>
            <span className="quick-icon tone-amber"><Edit3 /></span> تعديل الهوية
          </button>
          <button onClick={() => onNavigate("qr")}>
            <span className="quick-icon tone-indigo"><QrCode /></span> تحميل رمز QR
          </button>
        </section>
      </div>
    </>
  );
}

function Stat({
  icon: Icon,
  value,
  label,
  tone,
}: {
  icon: IconType;
  value: number;
  label: string;
  tone: "teal" | "indigo" | "rose" | "amber";
}) {
  return (
    <article className="stat">
      <div className={`stat-icon tone-${tone}`}>
        <Icon />
      </div>
      <span>{label}</span>
      <strong>{value ?? "—"}</strong>
      <small>بيانات القائمة الحالية</small>
    </article>
  );
}
