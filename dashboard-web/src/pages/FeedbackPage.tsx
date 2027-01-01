import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa6";
import {
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuLoaderCircle as LoaderCircle,
  LuMessageSquare as MessageSquare,
  LuMessageSquareHeart as MessageSquareHeart,
  LuMinus as Minus,
  LuRefreshCw as RefreshCw,
  LuThumbsDown as ThumbsDown,
  LuThumbsUp as ThumbsUp,
  LuUser as UserIcon,
} from "react-icons/lu";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ChartHost } from "../components/ChartHost";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { PeriodFilter } from "../components/PeriodFilter";
import { RefreshButton } from "../components/RefreshButton";
import { formatRangeSummary, getTodayRange, type DateRangeValue } from "../dateRange";
import { canEditSection } from "../permissions";
import type { FeedbackData, User } from "../types";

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

export function FeedbackPage({
  user,
  focusFeedbackId,
  onFocusFeedbackHandled,
}: {
  user?: User;
  focusFeedbackId?: string | null;
  onFocusFeedbackHandled?: () => void;
}) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, "feedback") : true;
  const initial = getTodayRange();
  const [period, setPeriod] = useState<DateRangeValue>({
    preset: "today",
    from: initial.from,
    to: initial.to,
  });
  const [commentFilter, setCommentFilter] = useState<"all" | "approved">("all");
  const [highlightedFeedbackId, setHighlightedFeedbackId] = useState<string | null>(null);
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

  const toggleApproval = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      apiRequest(`/dashboard/feedback/${id}/approval`, {
        method: "PATCH",
        body: JSON.stringify({ approved }),
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["feedback"] });
      toast.success(vars.approved ? "تم اعتماد التقييم للعرض في المنيو العام" : "تم إخفاء التقييم من المنيو العام");
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر تحديث حالة عرض التقييم."));
    },
  });

  useEffect(() => {
    if (!focusFeedbackId || !query.data) return;
    if (period.from || period.to) {
      setPeriod({ preset: "all", from: "", to: "" });
      return;
    }
    if (commentFilter !== "all") {
      setCommentFilter("all");
    }
    setHighlightedFeedbackId(focusFeedbackId);
    onFocusFeedbackHandled?.();
  }, [focusFeedbackId, query.data, commentFilter, period.from, period.to, onFocusFeedbackHandled]);

  useEffect(() => {
    if (!highlightedFeedbackId) return;
    let raf1 = 0;
    let raf2 = 0;
    const scrollToTarget = () => {
      const el = document.querySelector<HTMLElement>(`[data-feedback-id="${highlightedFeedbackId}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(scrollToTarget);
    });
    const retryTimer = window.setTimeout(scrollToTarget, 220);
    const clearTimer = window.setTimeout(() => {
      setHighlightedFeedbackId((cur) => (cur === highlightedFeedbackId ? null : cur));
    }, 3600);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(retryTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightedFeedbackId]);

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
    <PageTitle
      eyebrow="تقييم التجربة"
      title="آراء العملاء في المنيو الإلكتروني"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => {
              const d = query.data!;
              return {
                fileName: "تقرير-آراء-العملاء",
                title: "تقرير آراء وتقييمات العملاء",
                periodLabel: formatRangeSummary(period.from, period.to, "كل الفترات"),
                kpis: [
                  { label: "إجمالي التقييمات", value: d.total.toLocaleString("ar-EG"), tone: "indigo" },
                  { label: "أعجبتهم التجربة", value: `${d.counts.better} (${d.percentages.better}%)`, tone: "emerald" },
                  { label: "تجربة جيدة", value: `${d.counts.same} (${d.percentages.same}%)`, tone: "amber" },
                  { label: "تحتاج تحسين", value: `${d.counts.worse} (${d.percentages.worse}%)`, tone: "rose" },
                ],
                tables: [
                  {
                    title: "تعليقات العملاء وملاحظاتهم",
                    columns: [
                      { header: "التاريخ" },
                      { header: "التقييم", align: "center" },
                      { header: "التعليق" },
                      { header: "الاسم" },
                      { header: "الهاتف", align: "center" },
                      { header: "معتمد للعرض العام", align: "center" },
                    ],
                    rows: d.recentComments.map((c) => [
                      c.createdAt ? new Date(c.createdAt).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" }) : "—",
                      RATING_LABELS[c.rating],
                      c.comment || "—",
                      c.contactName || "مجهول",
                      c.contactPhone || "—",
                      c.approvedForPublic ? "نعم" : "لا",
                    ]),
                    emptyText: "لا توجد تعليقات في هذه الفترة.",
                  },
                ],
              };
            }}
          />
          <RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />
        </div>
      }
    />
    <p className="orders-explain">
      ملخص تقييمات العملاء لتجربة المنيو الإلكتروني. تُجمع الآراء بشكل مجهول بالكامل، ولا يظهر الاسم أو رقم الهاتف إلا إذا اختار العميل تركهما للتواصل معه بخصوص مشكلة.
    </p>

    <PeriodFilter value={period} onChange={setPeriod} allowAll allLabel="كل الفترات" />

    {query.isFetching && !query.isLoading && (
      <div className="fetching-pill" role="status">
        <LoaderCircle className="spin-icon" aria-hidden="true" />
        <span>جارٍ تحديث آراء العملاء…</span>
      </div>
    )}
    {query.isLoading && <Skeleton variant="feedback" />}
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
            <EmptyState
              icon={MessageSquareHeart}
              tone="amber"
              compact
              title="لا توجد تقييمات في هذه الفترة بعد"
              description="ستظهر نسب رضا العملاء والرسوم البيانية هنا فور إرسال أول تقييم."
            />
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
                      cursor={{ fill: "rgba(24, 100, 98, 0.08)" }}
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
          {(() => {
            const approvedCount = query.data.recentComments.filter((c) => c.approvedForPublic && c.allowPublicReview).length;
            const visibleComments =
              commentFilter === "approved"
                ? query.data.recentComments.filter((c) => c.approvedForPublic && c.allowPublicReview)
                : query.data.recentComments;
            return (
              <>
                <div className="feedback-comments-head">
                  <h3>أحدث التعليقات ({visibleComments.length})</h3>
                  <div className="feedback-filter-bar" role="group" aria-label="تصفية التعليقات">
                    <button
                      type="button"
                      className={`period-preset-btn${commentFilter === "all" ? " active" : ""}`}
                      onClick={() => setCommentFilter("all")}
                    >
                      الكل ({query.data.recentComments.length})
                    </button>
                    <button
                      type="button"
                      className={`period-preset-btn${commentFilter === "approved" ? " active" : ""}`}
                      onClick={() => setCommentFilter("approved")}
                    >
                      المعروضة في المنيو ({approvedCount})
                    </button>
                  </div>
                </div>
                {visibleComments.length === 0 ? (
                  <EmptyState
                    icon={MessageSquare}
                    tone="teal"
                    compact
                    title={
                      commentFilter === "approved"
                        ? "لم تعتمد أي تعليقات للعرض العام بعد"
                        : "لا توجد تعليقات مكتوبة في هذه الفترة"
                    }
                    description={
                      commentFilter === "approved"
                        ? "يمكنك اعتماد تعليقات العملاء الموافقين على النشر لتظهر في المنيو العام."
                        : "ستظهر هنا أي ملاحظات أو تعليقات يتركها العملاء على تجربة المنيو."
                    }
                  />
                ) : (
                  <div className="feedback-comments">
                    {visibleComments.map((item) => {
                      const isPendingThis = toggleApproval.isPending && toggleApproval.variables?.id === item._id;
                      const hasConsent = item.allowPublicReview === true;
                      const isApproved = Boolean(item.approvedForPublic && hasConsent);
                      const legacyApproval = Boolean(item.approvedForPublic && !hasConsent);
                      return (
                        <article
                          key={item._id}
                          data-feedback-id={item._id}
                          className={`feedback-comment-item${isApproved ? " is-approved" : ""}${highlightedFeedbackId === item._id ? " is-highlighted" : ""}`}
                        >
                          <header>
                            <div className="feedback-item-badges">
                              <span className={RATING_CLASS[item.rating]}>{RATING_LABELS[item.rating]}</span>
                              {isApproved && (
                                <span className="tag-pill tone-teal">معروض في المنيو</span>
                              )}
                              {legacyApproval && <span className="tag-pill">مخفي لعدم وجود موافقة العميل</span>}
                              {!hasConsent && !legacyApproval && <span className="tag-pill">خاص بالمقهى فقط</span>}
                            </div>
                            <small>
                              {item.createdAt ? new Date(item.createdAt).toLocaleString("ar-EG") : ""}
                            </small>
                          </header>
                          {item.comment && <p>{item.comment}</p>}
                          <div className="feedback-item-footer">
                            {(item.contactName || item.contactPhone) ? (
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
                            ) : <span />}
                            {canEdit && item.comment && (hasConsent || legacyApproval) && (
                              <button
                                type="button"
                                className={`small-button feedback-approve-btn ${item.approvedForPublic ? "secondary" : "primary"}`}
                                disabled={toggleApproval.isPending}
                                onClick={() => toggleApproval.mutate({ id: item._id, approved: !item.approvedForPublic })}
                              >
                                {isPendingThis ? (
                                  <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ التحديث…</>
                                ) : item.approvedForPublic ? (
                                  <><EyeOff aria-hidden="true" /> {legacyApproval ? "إلغاء الاعتماد القديم" : "إخفاء من المنيو"}</>
                                ) : (
                                  <><Eye aria-hidden="true" /> عرض في المنيو</>
                                )}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </section>
      </>
    )}
  </>;
}
