import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCircleAlert as AlertCircle,
  LuLoaderCircle as LoaderCircle,
  LuPencil as Pencil,
  LuShieldAlert as ShieldAlert,
  LuShieldCheck as ShieldCheck,
  LuTrash2 as Trash2,
  LuUsers as Users,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { RefreshButton } from "../components/RefreshButton";
import {
  DEFAULT_EDITOR_PERMISSIONS,
  isSuperAdmin,
  ROLE_PRESETS,
  SECTION_DEFINITIONS,
} from "../permissions";
import type { CustomRole, PermissionLevel, PermissionsMap, SectionKey, User } from "../types";

type RolesResponse = { roles: CustomRole[] };

export function RolesPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const allowed = isSuperAdmin(user);

  const [editingRole, setEditingRole] = useState<CustomRole | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissions, setPermissions] = useState<PermissionsMap>({ ...DEFAULT_EDITOR_PERMISSIONS });
  const [validationError, setValidationError] = useState("");
  const [nameError, setNameError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<CustomRole | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const query = useQuery<RolesResponse>({
    queryKey: ["roles"],
    queryFn: () => apiRequest("/dashboard/roles"),
    enabled: allowed,
  });

  const resetForm = () => {
    setEditingRole(null);
    setName("");
    setDescription("");
    setPermissions({ ...DEFAULT_EDITOR_PERMISSIONS });
    setValidationError("");
    setNameError("");
  };

  const createRole = useMutation({
    mutationFn: (payload: { name: string; description: string; permissions: PermissionsMap }) =>
      apiRequest<{ role: CustomRole }>("/dashboard/roles", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success(`تم إنشاء الدور ${res.role.name} بنجاح`);
    },
    onError: (err) => toast.error(friendlyError(err, "تعذر إنشاء الدور.")),
  });

  const updateRole = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { name: string; description: string; permissions: PermissionsMap } }) =>
      apiRequest<{ role: CustomRole }>(`/dashboard/roles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast.success(`تم تحديث صلاحيات الدور ${res.role.name} بنجاح`);
    },
    onError: (err) => toast.error(friendlyError(err, "تعذر تحديث الدور.")),
  });

  const deleteRole = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/dashboard/roles/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success("تم حذف الدور بنجاح");
    },
    onError: (err) => toast.error(friendlyError(err, "تعذر حذف الدور.")),
  });

  if (!allowed) {
    return <>
      <PageTitle eyebrow="إدارة الصلاحيات" title="الأدوار والقواعد" />
      <div className="page-error" role="alert">
        <span><ShieldAlert /> هذه الصفحة متاحة للمشرف العام (المدير) فقط.</span>
      </div>
    </>;
  }

  const startEditing = (role: CustomRole) => {
    setValidationError("");
    createRole.reset();
    updateRole.reset();
    setEditingRole(role);
    setName(role.name);
    setDescription(role.description || "");
    setPermissions({ ...role.permissions });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const setSectionLevel = (section: SectionKey, level: PermissionLevel) => {
    setValidationError("");
    setPermissions((cur) => ({ ...cur, [section]: level }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError("");
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      const msg = "يرجى إدخال اسم الدور (حرفين على الأقل).";
      setNameError(msg);
      setValidationError(msg);
      formRef.current?.querySelector<HTMLInputElement>('[data-field="roleName"]')?.focus();
      return;
    }
    setNameError("");
    const payload = {
      name: trimmedName,
      description: description.trim(),
      permissions,
    };
    if (editingRole) {
      updateRole.mutate({ id: editingRole._id, payload });
    } else {
      createRole.mutate(payload);
    }
  };

  const mutationError = createRole.error || updateRole.error;
  const displayedError = validationError || (mutationError ? friendlyError(mutationError, "تعذر حفظ الدور. يرجى المحاولة مرة أخرى.") : "");
  const isSaving = createRole.isPending || updateRole.isPending;
  const roles = query.data?.roles ?? [];

  return <>
    <PageTitle
      eyebrow="صلاحيات المشرف العام"
      title="الأدوار والقواعد"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => ({
              fileName: "تقرير-الأدوار-والصلاحيات",
              title: "تقرير الأدوار والقواعد",
              kpis: [
                { label: "إجمالي الأدوار المخصصة", value: roles.length.toLocaleString("ar-EG"), tone: "indigo" },
              ],
              tables: [{
                title: "قائمة الأدوار والصلاحيات",
                columns: [
                  { header: "اسم الدور" },
                  { header: "الوصف" },
                  { header: "الأقسام المصرح بها" },
                ],
                rows: roles.map((role) => [
                  role.name,
                  role.description || "—",
                  SECTION_DEFINITIONS
                    .filter((s) => role.permissions[s.key] && role.permissions[s.key] !== "none")
                    .map((s) => `${s.label} (${role.permissions[s.key] === "edit" ? "تعديل" : "عرض"})`)
                    .join(" ، ") || "لا توجد صلاحيات",
                ]),
              }],
            })}
          />
          <RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />
        </div>
      }
    />
    <p className="orders-explain">
      أنشئ قواعد وأدوار مخصصة وحدد بدقة الأقسام التي يستطيع كل دور عرضها أو تعديلها، ثم عيّن الدور المناسب لكل موظف من صفحة الموظفين.
    </p>

    <div className="roles-layout">
      <form ref={formRef} className="ordering-settings-card settings-panel roles-editor-card" onSubmit={submit} noValidate>
        <div className="settings-card-head">
          <div className="audit-actor">
            <span className="audit-action-icon tone-teal" aria-hidden="true"><ShieldCheck /></span>
            <div>
              <h3>{editingRole ? `تعديل الدور: ${editingRole.name}` : "إنشاء دور جديد"}</h3>
              <p>حدّد اسم الدور وصلاحيات كل قسم في لوحة التحكم.</p>
            </div>
          </div>
          {editingRole && (
            <button type="button" className="secondary small-button" onClick={resetForm} disabled={isSaving}>
              إلغاء التعديل
            </button>
          )}
        </div>

        <fieldset className="form-fieldset" disabled={isSaving}>
        <div className="two">
          <label>
            اسم الدور
            <input
              data-field="roleName"
              aria-invalid={Boolean(nameError)}
              value={name}
              onChange={(e) => { setValidationError(""); setNameError(""); setName(e.target.value); }}
              placeholder="مثال: كاشير الطلبات"
              minLength={2}
              maxLength={60}
              required
            />
            {nameError && <small className="field-error">{nameError}</small>}
          </label>
          <label>
            وصف مختصر (اختياري)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثال: متابعة الطلبات وتوفر الأصناف"
              maxLength={200}
            />
          </label>
        </div>

        <div className="preset-bar">
          <small>قوالب جاهزة سريعة:</small>
          <div className="preset-chips">
            {ROLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="filter-chip"
                onClick={() => {
                  setValidationError("");
                  setPermissions({ ...preset.permissions });
                  if (preset.id === "clear") {
                    if (!editingRole) {
                      setName("");
                      setDescription("");
                    }
                  } else if (!editingRole) {
                    setName(preset.label);
                    setDescription(preset.description);
                  }
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="perm-matrix" role="group" aria-label="صلاحيات الأقسام">
          {SECTION_DEFINITIONS.map((section) => {
            const currentLevel = permissions[section.key] ?? "none";
            const options: Array<{ level: PermissionLevel; label: string }> = section.readOnly
              ? [
                  { level: "none", label: "مخفي" },
                  { level: "view", label: "عرض" },
                ]
              : [
                  { level: "none", label: "مخفي" },
                  { level: "view", label: "عرض فقط" },
                  { level: "edit", label: "عرض وتعديل" },
                ];

            return (
              <div key={section.key} className="perm-row">
                <div className="perm-meta">
                  <strong>{section.label}</strong>
                  <small>{section.hint}</small>
                </div>
                <div className="perm-segment" role="group" aria-label={`صلاحية ${section.label}`}>
                  {options.map((opt) => (
                    <button
                      key={opt.level}
                      type="button"
                      className={`perm-opt tone-${opt.level}${currentLevel === opt.level ? " active" : ""}`}
                      aria-pressed={currentLevel === opt.level}
                      onClick={() => setSectionLevel(section.key, opt.level)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        </fieldset>

        {displayedError && (
          <div className="status-message error" role="alert">
            <AlertCircle aria-hidden="true" /><span>{displayedError}</span>
          </div>
        )}

        <div className="identity-actions-row">
          <button className="primary settings-submit" disabled={isSaving}>
            {isSaving ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : editingRole ? "حفظ تعديلات الدور" : "إنشاء الدور"}
          </button>
          {editingRole && (
            <button type="button" className="secondary" onClick={resetForm} disabled={isSaving}>
              إنشاء دور جديد بدلًا من ذلك
            </button>
          )}
        </div>
      </form>

      <div className="roles-list-column">
        <div className="order-card roles-builtin-card">
          <div className="audit-actor">
            <span className="audit-action-icon tone-teal" aria-hidden="true"><ShieldCheck /></span>
            <div style={{ display: "grid", gap: 4 }}>
              <strong>الأدوار الأساسية في النظام</strong>
              <small>المدير (المشرف العام) يمتلك كل الصلاحيات دائمًا، ودور «محرر» هو الافتراضي عند عدم اختيار دور مخصص.</small>
            </div>
          </div>
        </div>

        <div className="staff-list-head">
          <h3>الأدوار المخصصة</h3>
          {query.data && (
            <span className="tag-pill tone-violet">{roles.length} أدوار</span>
          )}
        </div>

        {query.isLoading && <Skeleton variant="roles" />}
        {query.isError && (
          <div className="page-error">
            تعذر تحميل الأدوار. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
          </div>
        )}

        {query.data && roles.length === 0 && (
          <EmptyState
            icon={ShieldCheck}
            tone="violet"
            compact
            title="لم يتم إنشاء أدوار مخصصة بعد"
            description="أنشئ أول دور من النموذج لتحديد صلاحيات كل موظف بدقة."
          />
        )}

        <div className="order-list">
          {roles.map((role) => {
            const granted = SECTION_DEFINITIONS.filter((s) => (role.permissions[s.key] ?? "none") !== "none");
            return (
              <article key={role._id} className="order-card role-card tone-violet">
                <header className="staff-member-head">
                  <div className="audit-actor">
                    <span className="audit-action-icon tone-violet" aria-hidden="true"><ShieldCheck /></span>
                    <div>
                      <strong>{role.name}</strong>
                      <small>{role.description || "دور مخصص بصلاحيات محددة"}</small>
                    </div>
                  </div>
                  <span className="tag-pill tone-indigo">
                    <Users aria-hidden="true" />
                    {role.assignedCount} {role.assignedCount === 1 ? "موظف" : "موظفين"}
                  </span>
                </header>

                <div className="role-grants-wrap">
                  {granted.length === 0 ? (
                    <span className="tag-pill tone-slate">بدون صلاحيات مفعلة</span>
                  ) : (
                    granted.map((sec) => {
                      const level = role.permissions[sec.key];
                      return (
                        <span
                          key={sec.key}
                          className={`tag-pill ${level === "edit" ? "tone-emerald" : "tone-sky"}`}
                        >
                          {sec.label}: {level === "edit" ? "تعديل" : "عرض"}
                        </span>
                      );
                    })
                  )}
                </div>

                <footer className="staff-member-foot">
                  <small>
                    {role.updatedAt
                      ? `آخر تحديث ${new Date(role.updatedAt).toLocaleDateString("ar-EG", { dateStyle: "medium" })}`
                      : ""}
                  </small>
                  <div className="staff-member-actions">
                    <button
                      type="button"
                      className="secondary small-button"
                      onClick={() => startEditing(role)}
                    >
                      <Pencil /> تعديل الصلاحيات
                    </button>
                    <button
                      type="button"
                      className="order-cancel-btn small-button"
                      disabled={deleteRole.isPending}
                      onClick={() => { deleteRole.reset(); setDeleteTarget(role); }}
                    >
                      <Trash2 /> حذف
                    </button>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      </div>
    </div>

    {deleteTarget && (
      <ConfirmDialog
        title="حذف الدور الوظيفي"
        message={`هل أنت متأكد من حذف الدور «${deleteTarget.name}»؟`}
        confirmLabel="تأكيد الحذف"
        pendingLabel="جارٍ الحذف…"
        pending={deleteRole.isPending}
        error={deleteRole.isError ? friendlyError(deleteRole.error, "تعذر حذف الدور.") : undefined}
        onConfirm={() => deleteRole.mutate(deleteTarget._id)}
        onCancel={() => { deleteRole.reset(); setDeleteTarget(null); }}
      />
    )}
  </>;
}
