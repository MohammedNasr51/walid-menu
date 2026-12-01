import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { IconType } from "react-icons";
import {
  LuArrowLeft as ArrowLeft,
  LuCakeSlice as CakeSlice,
  LuChevronDown as ChevronDown,
  LuCircleCheck as CheckCircle2,
  LuCloudUpload as CloudUpload,
  LuCopy as Copy,
  LuKeyRound as KeyRound,
  LuLayers as Layers3,
  LuMapPin as MapPin,
  LuMessageSquare as MessageSquare,
  LuPalette as Palette,
  LuPencil as Pencil,
  LuPlus as Plus,
  LuRefreshCw as RefreshCw,
  LuRotateCcw as RotateCcw,
  LuShieldAlert as ShieldAlert,
  LuShoppingBag as ShoppingBag,
  LuTag as Tag,
  LuTrash2 as Trash2,
  LuUserCheck as UserCheck,
  LuUsers as Users,
  LuUserX as UserX,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { buildAuditChangeRows, formatAuditSummary } from "../auditFormat";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { AuditLogEntry, User } from "../types";

type AuditLogsResponse = { logs: AuditLogEntry[] };
type Tone = "teal" | "indigo" | "violet" | "amber" | "sky" | "emerald" | "rose" | "slate";

const ENTITY_LABELS: Record<string, string> = {
  branding: "الهوية",
  category: "الأقسام",
  product: "المنتجات",
  location: "الفروع",
  order: "الطلبات",
  ordering_settings: "واتساب الطلبات",
  staff: "الموظفون",
  offer: "العروض",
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
  offer: "violet",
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
  offer: Tag,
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

const ROLE_LABELS: Record<string, string> = {
  owner: "المدير",
  editor: "محرر",
};

const MAX_COLLAPSED_ROWS = 3;

export function AuditLogsPage({ user }: { user: User }) {
  const isOwner = user.role === "owner";
  const [entityFilter, setEntityFilter] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const query = useQuery<AuditLogsResponse>({
    queryKey: ["audit-logs", entityFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: "100" });
      if (entityFilter) params.set("entity", entityFilter);
      return apiRequest(`/dashboard/audit-logs?${params.toString()}`);
    },
    enabled: isOwner,
  });

  if (!isOwner) {
    return <>
      <PageTitle eyebrow="الرقابة والمتابعة" title="سجل النشاط" />
      <div className="page-error" role="alert">
        <span><ShieldAlert /> سجل النشاط متاح لمدير الحساب فقط.</span>
      </div>
    </>;
  }

  return <>
    <PageTitle eyebrow="الرقابة والمتابعة" title="سجل النشاط" />
    <p className="orders-explain">
      ملخص مبسط لكل التعديلات التي تمت على المنيو والطلبات والحسابات، مع اسم المنفذ والوقت وما تم تغييره.
    </p>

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
      <span>{query.data ? `${query.data.logs.length} سجل` : ""}</span>
    </div>

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل سجل النشاط. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data?.logs.length === 0 && <div className="table-empty">لا توجد سجلات مطابقة بعد.</div>}

    <div className="order-list">
      {query.data?.logs.map((entry) => {
        const actionTone = ACTION_TONES[entry.action] || "slate";
        const entityTone = ENTITY_TONES[entry.entity] || "slate";
        const ActionIcon = ACTION_ICONS[entry.action] || CheckCircle2;
        const EntityIcon = ENTITY_ICONS[entry.entity] || Layers3;
        const rows = buildAuditChangeRows(entry.before, entry.after);
        const expanded = Boolean(expandedIds[entry._id]);
        const visibleRows = expanded ? rows : rows.slice(0, MAX_COLLAPSED_ROWS);
        const hiddenCount = rows.length - visibleRows.length;
        const actorName = entry.actor.name || entry.actor.email || "مستخدم غير معروف";
        const actorRole = entry.actor.role ? ` (${ROLE_LABELS[entry.actor.role] || entry.actor.role})` : "";
        const formattedDate = entry.createdAt
          ? new Date(entry.createdAt).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" })
          : "تاريخ غير مسجل";

        return (
          <article key={entry._id} className={`order-card audit-card tone-${actionTone}`}>
            <header>
              <div className="audit-actor">
                <span className={`audit-action-icon tone-${actionTone}`} aria-hidden="true">
                  <ActionIcon />
                </span>
                <div>
                  <strong>{formatAuditSummary(entry)}</strong>
                  <small>
                    بواسطة {actorName}{actorRole} · {formattedDate}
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
  </>;
}
