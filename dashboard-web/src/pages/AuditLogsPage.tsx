import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LuShieldAlert as ShieldAlert } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { AuditLogEntry, User } from "../types";

type AuditLogsResponse = { logs: AuditLogEntry[] };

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

const ROLE_LABELS: Record<string, string> = {
  owner: "المدير",
  editor: "محرر",
};

function formatSnapshotValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.ar === "string" || typeof obj.en === "string") {
      return String(obj.ar || obj.en || "—");
    }
    return JSON.stringify(value);
  }
  return String(value);
}

function renderSnapshot(title: string, data: Record<string, unknown> | null) {
  if (!data || Object.keys(data).length === 0) return null;
  return (
    <div className="audit-diff-box">
      <strong>{title}</strong>
      <ul>
        {Object.entries(data).map(([key, val]) => (
          <li key={key}>
            <span>{key}:</span> <b>{formatSnapshotValue(val)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuditLogsPage({ user }: { user: User }) {
  const isOwner = user.role === "owner";
  const [entityFilter, setEntityFilter] = useState("");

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
      يعرض هذا السجل جميع عمليات الإنشاء والتعديل والحذف والاستعادة وتغيير الحالة مع اسم المنفذ والوقت وملخص ما تغيّر.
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
      {query.data?.logs.map((entry) => (
        <article key={entry._id} className="order-card audit-card">
          <header>
            <div>
              <strong>
                {entry.actor.name || entry.actor.email || "مستخدم غير معروف"}
                {entry.actor.role ? ` (${ROLE_LABELS[entry.actor.role] || entry.actor.role})` : ""}
              </strong>
              <small>
                {entry.createdAt ? new Date(entry.createdAt).toLocaleString("ar-EG") : "تاريخ غير مسجل"}
              </small>
            </div>
            <div className="staff-badges">
              <span className="badge-role">{ENTITY_LABELS[entry.entity] || entry.entity}</span>
              <span className="badge-active">{ACTION_LABELS[entry.action] || entry.action}</span>
              {entry.isLegacy && <span className="badge-legacy">سجل قديم</span>}
            </div>
          </header>

          {entry.summary && <p className="audit-summary">{entry.summary}</p>}
          {entry.isLegacy && !entry.summary && (
            <p className="audit-summary">سجل قديم قبل تفعيل ملخص قبل/بعد.</p>
          )}

          {(entry.before || entry.after) && (
            <div className="audit-diff-grid">
              {renderSnapshot("قبل التغيير", entry.before)}
              {renderSnapshot("بعد التغيير", entry.after)}
            </div>
          )}
        </article>
      ))}
    </div>
  </>;
}
