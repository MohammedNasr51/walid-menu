import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { IconType } from "react-icons";
import {
  LuArrowLeft as ArrowLeft,
  LuCakeSlice as CakeSlice,
  LuChevronDown as ChevronDown,
  LuCircleCheck as CheckCircle2,
  LuClipboardList as ClipboardList,
  LuCloudUpload as CloudUpload,
  LuCopy as Copy,
  LuKeyRound as KeyRound,
  LuLayers as Layers3,
  LuLoaderCircle as LoaderCircle,
  LuMapPin as MapPin,
  LuMessageSquare as MessageSquare,
  LuPalette as Palette,
  LuPencil as Pencil,
  LuPlus as Plus,
  LuRefreshCw as RefreshCw,
  LuRotateCcw as RotateCcw,
  LuShield as Shield,
  LuShieldAlert as ShieldAlert,
  LuShieldCheck as ShieldCheck,
  LuShoppingBag as ShoppingBag,
  LuTag as Tag,
  LuTrash2 as Trash2,
  LuUserCheck as UserCheck,
  LuUsers as Users,
  LuUserX as UserX,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { buildAuditChangeRows, formatAuditSummary } from "../auditFormat";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { PeriodFilter } from "../components/PeriodFilter";
import { RefreshButton } from "../components/RefreshButton";
import { formatRangeSummary, getTodayRange, type DateRangeValue } from "../dateRange";
import { canViewSection, getDisplayRoleLabel, isSuperAdmin } from "../permissions";
import type { AuditLogEntry, CustomRole, User } from "../types";

type AuditLogsPageResponse = {
  logs: AuditLogEntry[];
  hasMore?: boolean;
  nextSkip?: number | null;
};
type RolesResponse = { roles: CustomRole[] };
type Tone = "teal" | "indigo" | "violet" | "amber" | "sky" | "emerald" | "rose" | "slate";

const PAGE_SIZE = 25;

const ENTITY_LABELS: Record<string, string> = {
  branding: "الهوية",
  category: "الأقسام",
  product: "المنتجات",
  location: "الفروع",
  order: "الطلبات",
  ordering_settings: "واتساب الطلبات",
  staff: "الموظفون",
  role: "الأدوار والصلاحيات",
  offer: "العروض",
  feedback: "آراء العملاء",
  publication: "النشر",
};

const ENTITY_TONES: Record<string, Tone> = {
  branding: "amber",
  category: "indigo",
  product: "teal",
  location: "sky",
  order: "emerald",
  ordering_settings: "sky",
  staff: "rose",
  role: "violet",
  offer: "violet",
  feedback: "amber",
  publication: "teal",
};

const ENTITY_ICONS: Record<string, IconType> = {
  branding: Palette,
  category: Layers3,
  product: CakeSlice,
  location: MapPin,
  order: ShoppingBag,
  ordering_settings: MessageSquare,
  staff: Users,
  role: ShieldCheck,
  offer: Tag,
  feedback: MessageSquare,
  publication: CloudUpload,
};

const ACTION_LABELS: Record<string, string> = {
  create: "إنشاء",
  update: "تعديل",
  delete: "حذف",
  restore: "استعادة",
  duplicate: "نسخ",
  status_change: "تغيير الحالة",
  disable: "تعطيل",
  enable: "تفعيل",
  password_reset: "إعادة تعيين كلمة المرور",
  password_change: "تغيير كلمة المرور",
  publish: "نشر",
};

const ACTION_TONES: Record<string, Tone> = {
  create: "emerald",
  enable: "emerald",
  restore: "emerald",
  publish: "emerald",
  update: "amber",
  status_change: "amber",
  duplicate: "sky",
  delete: "rose",
  disable: "rose",
  password_reset: "violet",
  password_change: "violet",
};

const ACTION_ICONS: Record<string, IconType> = {
  create: Plus,
  update: Pencil,
  delete: Trash2,
  restore: RotateCcw,
  duplicate: Copy,
  status_change: RefreshCw,
  disable: UserX,
  enable: UserCheck,
  password_reset: KeyRound,
  password_change: KeyRound,
  publish: CloudUpload,
};

const MAX_COLLAPSED_ROWS = 3;

function actorRoleTone(actor: AuditLogEntry["actor"]): Tone {
  if (actor.role === "owner" || actor.role === "super-admin") return "teal";
  if (actor.roleName?.trim()) return "violet";
  if (actor.role === "editor") return "indigo";
  return "slate";
}

export function AuditLogsPage({
  user,
  focusAuditId,
  onFocusAuditHandled,
}: {
  user: User;
  focusAuditId?: string | null;
  onFocusAuditHandled?: () => void;
}) {
  const canView = canViewSection(user, "audit_logs");
  const canLoadRoles = canView && (isSuperAdmin(user) || canViewSection(user, "staff"));
  const [entityFilter, setEntityFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const initial = getTodayRange();
  const [period, setPeriod] = useState<DateRangeValue>({
    preset: "today",
    from: initial.from,
    to: initial.to,
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [highlightedAuditId, setHighlightedAuditId] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const rolesQuery = useQuery<RolesResponse>({
    queryKey: ["roles"],
    queryFn: () => apiRequest("/dashboard/roles"),
    enabled: canLoadRoles,
    retry: false,
  });

  const query = useInfiniteQuery<AuditLogsPageResponse>({
    queryKey: ["audit-logs", entityFilter, roleFilter, period.from, period.to],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        skip: String(pageParam ?? 0),
      });
      if (entityFilter) params.set("entity", entityFilter);
      if (roleFilter) params.set("role", roleFilter);
      if (period.from) params.set("from", period.from);
      if (period.to) params.set("to", period.to);
      return apiRequest(`/dashboard/audit-logs?${params.toString()}`);
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && typeof lastPage.nextSkip === "number" ? lastPage.nextSkip : undefined,
    enabled: canView,
  });

  const visibleLogs = useMemo(
    () => query.data?.pages.flatMap((page) => page.logs) ?? [],
    [query.data],
  );

  useEffect(() => {
    if (!focusAuditId || !query.data) return;
    if (entityFilter || roleFilter || period.from || period.to) {
      if (entityFilter) setEntityFilter("");
      if (roleFilter) setRoleFilter("");
      if (period.from || period.to) setPeriod({ preset: "all", from: "", to: "" });
      return;
    }
    if (!visibleLogs.some((log) => log._id === focusAuditId)) {
      onFocusAuditHandled?.();
      return;
    }
    setExpandedIds((prev) => ({ ...prev, [focusAuditId]: true }));
    setHighlightedAuditId(focusAuditId);
    onFocusAuditHandled?.();
  }, [focusAuditId, query.data, visibleLogs, entityFilter, roleFilter, period.from, period.to, onFocusAuditHandled]);

  useEffect(() => {
    if (!highlightedAuditId) return;
    let raf1 = 0;
    let raf2 = 0;
    const scrollToTarget = () => {
      const el = document.querySelector<HTMLElement>(`[data-audit-id="${highlightedAuditId}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(scrollToTarget);
    });
    const retryTimer = window.setTimeout(scrollToTarget, 220);
    const clearTimer = window.setTimeout(() => {
      setHighlightedAuditId((cur) => (cur === highlightedAuditId ? null : cur));
    }, 3600);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(retryTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightedAuditId]);

  const customRoles = useMemo(
    () => (rolesQuery.data?.roles ?? []).map((r) => r.name).filter(Boolean),
    [rolesQuery.data],
  );

  useEffect(() => {
    if (!canView || !query.hasNextPage || query.isFetchingNextPage) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void query.fetchNextPage();
        }
      },
      { rootMargin: "260px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [canView, query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  if (!canView) {
    return <>
      <PageTitle eyebrow="الرقابة والمتابعة" title="سجل النشاط" />
      <div className="page-error" role="alert">
        <span><ShieldAlert /> سجل النشاط متاح لمدير الحساب فقط.</span>
      </div>
    </>;
  }

  return <>
    <PageTitle
      eyebrow="الرقابة والمتابعة"
      title="سجل النشاط"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => ({
              fileName: "تقرير-سجل-النشاط",
              title: "تقرير سجل النشاط والرقابة",
              periodLabel: formatRangeSummary(period.from, period.to, "كل التواريخ"),
              kpis: [
                { label: "عدد السجلات المحمّلة", value: visibleLogs.length.toLocaleString("ar-EG"), tone: "teal" },
              ],
              tables: [{
                title: "سجل التعديلات",
                columns: [
                  { header: "التاريخ والوقت" },
                  { header: "الموظف" },
                  { header: "الدور", align: "center" },
                  { header: "القسم", align: "center" },
                  { header: "الإجراء", align: "center" },
                  { header: "الملخص" },
                ],
                rows: visibleLogs.map((log) => [
                  log.createdAt ? new Date(log.createdAt).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" }) : "—",
                  log.actor.name || log.actor.email || "—",
                  getDisplayRoleLabel({ role: log.actor.role, roleName: log.actor.roleName }),
                  ENTITY_LABELS[log.entity] ?? log.entity,
                  ACTION_LABELS[log.action] ?? log.action,
                  formatAuditSummary(log),
                ]),
                emptyText: "لا توجد سجلات نشاط في هذه الفترة.",
              }],
            })}
          />
          <RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />
        </div>
      }
    />
    <p className="orders-explain">
      ملخص مبسط لكل التعديلات التي تمت على المنيو والطلبات والحسابات، مع إمكانية التصفية بالتاريخ والقسم والدور والتحميل التلقائي عند التمرير.
    </p>

    <PeriodFilter value={period} onChange={setPeriod} allowAll allLabel="كل التواريخ" />

    <div className="toolbar audit-toolbar">
      <label>
        تصفية حسب القسم:
        <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
          <option value="">كل الأقسام</option>
          {Object.entries(ENTITY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </label>
      <label>
        تصفية حسب الدور:
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">كل الأدوار</option>
          <option value="owner">المدير</option>
          <option value="super-admin">المشرف العام</option>
          <option value="editor">محرر (افتراضي)</option>
          {customRoles.map((roleName) => (
            <option key={roleName} value={roleName}>{roleName}</option>
          ))}
        </select>
      </label>
      <span>
        {query.data
          ? `${visibleLogs.length} سجل${query.hasNextPage ? " +" : ""}`
          : ""}
      </span>
    </div>

    {query.isFetching && !query.isLoading && !query.isFetchingNextPage && (
      <div className="fetching-pill" role="status">
        <LoaderCircle className="spin-icon" aria-hidden="true" />
        <span>جارٍ تحديث السجل…</span>
      </div>
    )}
    {query.isLoading && <Skeleton variant="audit" />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل سجل النشاط. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && visibleLogs.length === 0 && (
      <EmptyState
        icon={ClipboardList}
        tone="slate"
        title="لا توجد سجلات نشاط في هذه الفترة"
        description="جرّب اختيار فترة أوسع أو تغيير تصفية القسم والدور لعرض السجلات السابقة."
      />
    )}

    <div className="order-list">
      {visibleLogs.map((entry) => {
        const actionTone = ACTION_TONES[entry.action] || "slate";
        const entityTone = ENTITY_TONES[entry.entity] || "slate";
        const roleTone = actorRoleTone(entry.actor);
        const ActionIcon = ACTION_ICONS[entry.action] || CheckCircle2;
        const EntityIcon = ENTITY_ICONS[entry.entity] || Layers3;
        const rows = buildAuditChangeRows(entry.before, entry.after);
        const expanded = Boolean(expandedIds[entry._id]);
        const visibleRows = expanded ? rows : rows.slice(0, MAX_COLLAPSED_ROWS);
        const hiddenCount = rows.length - visibleRows.length;
        const actorName = entry.actor.name || entry.actor.email || "مستخدم غير معروف";
        const actorRoleLabel = getDisplayRoleLabel(entry.actor);
        const formattedDate = entry.createdAt
          ? new Date(entry.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })
          : "تاريخ غير مسجل";

        return (
          <article
            key={entry._id}
            data-audit-id={entry._id}
            className={`order-card audit-card tone-${actionTone}${highlightedAuditId === entry._id ? " is-highlighted" : ""}`}
          >
            <header>
              <div className="audit-actor">
                <span className={`audit-action-icon tone-${actionTone}`} aria-hidden="true">
                  <ActionIcon />
                </span>
                <div>
                  <strong>{formatAuditSummary(entry)}</strong>
                  <small className="audit-actor-meta">
                    <span>بواسطة {actorName}</span>
                    <span className={`tag-pill audit-role-badge tone-${roleTone}`}>
                      <Shield aria-hidden="true" />
                      الدور: {actorRoleLabel}
                    </span>
                    <span>· {formattedDate}</span>
                  </small>
                </div>
              </div>
              <div className="staff-badges">
                <span className={`tag-pill tone-${entityTone}`}>
                  <EntityIcon aria-hidden="true" />
                  {ENTITY_LABELS[entry.entity] || entry.entity}
                </span>
                <span className={`tag-pill tone-${actionTone}`}>
                  <ActionIcon aria-hidden="true" />
                  {ACTION_LABELS[entry.action] || entry.action}
                </span>
                {entry.isLegacy && <span className="tag-pill tone-slate">سجل قديم</span>}
              </div>
            </header>

            {rows.length > 0 && (
              <div className="audit-changes">
                {visibleRows.map((row) => (
                  <div className="audit-change-row" key={row.key}>
                    <span className="audit-change-label">{row.label}</span>
                    {row.before !== null && row.after !== null ? (
                      <div className="audit-change-pair">
                        <span className="audit-val audit-val-before" title="قبل التغيير">
                          <small>قبل التغيير:</small> {row.before}
                        </span>
                        <ArrowLeft className="audit-change-arrow" aria-hidden="true" />
                        <span className="audit-val audit-val-after" title="بعد التغيير">
                          <small>بعد التغيير:</small> {row.after}
                        </span>
                      </div>
                    ) : (
                      <span className={`audit-val ${row.after !== null ? "audit-val-after" : "audit-val-before"}`}>
                        {row.after ?? row.before}
                      </span>
                    )}
                  </div>
                ))}

                {rows.length > MAX_COLLAPSED_ROWS && (
                  <button
                    type="button"
                    className={`audit-more-btn ${expanded ? "open" : ""}`}
                    onClick={() => setExpandedIds((cur) => ({ ...cur, [entry._id]: !cur[entry._id] }))}
                  >
                    <ChevronDown aria-hidden="true" />
                    {expanded ? "إخفاء التفاصيل الإضافية" : `عرض ${hiddenCount} تفاصيل إضافية`}
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>

    {visibleLogs.length > 0 && (
      <div ref={loadMoreRef} className="infinite-scroll-footer">
        {query.isFetchingNextPage ? (
          <span>جارٍ تحميل المزيد من السجلات…</span>
        ) : query.hasNextPage ? (
          <button type="button" className="secondary small-button" onClick={() => void query.fetchNextPage()}>
            تحميل المزيد من السجلات
          </button>
        ) : (
          <small>تم عرض جميع السجلات المطابقة ({visibleLogs.length})</small>
        )}
      </div>
    )}
  </>;
}
