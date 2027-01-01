import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCheck as Check,
  LuCircleAlert as AlertCircle,
  LuCopy as Copy,
  LuKeyRound as KeyRound,
  LuLoaderCircle as LoaderCircle,
  LuShield as Shield,
  LuShieldAlert as ShieldAlert,
  LuUserCheck as UserCheck,
  LuUserPlus as UserPlus,
  LuUserX as UserX,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { RefreshButton } from "../components/RefreshButton";
import {
  canEditSection,
  canViewSection,
  DEFAULT_EDITOR_PERMISSIONS,
  getDisplayRoleLabel,
  SECTION_DEFINITIONS,
} from "../permissions";
import type { CustomRole, StaffUser, User } from "../types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type StaffResponse = { users: StaffUser[] };
type RolesResponse = { roles: CustomRole[] };
type PasswordResult = { user: StaffUser; temporaryPassword: string };

function initialsFor(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "؟"
  );
}

export function StaffPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const canView = canViewSection(user, "staff");
  const canEdit = canEditSection(user, "staff");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [oneTimeSecret, setOneTimeSecret] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const query = useQuery<StaffResponse>({
    queryKey: ["staff"],
    queryFn: () => apiRequest("/dashboard/staff"),
    enabled: canView,
  });

  const rolesQuery = useQuery<RolesResponse>({
    queryKey: ["roles"],
    queryFn: () => apiRequest("/dashboard/roles"),
    enabled: canView,
  });

  const roles = rolesQuery.data?.roles ?? [];
  const selectedRole = useMemo(
    () => roles.find((r) => r._id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );
  const activePerms = selectedRole ? selectedRole.permissions : DEFAULT_EDITOR_PERMISSIONS;

  const createStaff = useMutation({
    mutationFn: (payload: { name: string; email: string; roleId: string | null }) =>
      apiRequest<PasswordResult>("/dashboard/staff", {
        method: "POST",
        body: JSON.stringify({ ...payload, role: "editor" }),
      }),
    onSuccess: (result) => {
      setName("");
      setEmail("");
      setSelectedRoleId("");
      setCopied(false);
      setOneTimeSecret({ email: result.user.email, password: result.temporaryPassword });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success(`تم إنشاء حساب الموظف ${result.user.name} بنجاح`);
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر إنشاء حساب الموظف."));
    },
  });

  const changeStaffRole = useMutation({
    mutationFn: ({ id, roleId }: { id: string; roleId: string | null }) =>
      apiRequest<{ user: StaffUser }>(`/dashboard/staff/${id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ roleId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success("تم تحديث الدور الوظيفي للموظف بنجاح");
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر تحديث الدور الوظيفي."));
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiRequest<{ user: StaffUser }>(`/dashboard/staff/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      }),
    onSuccess: (res) => {
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast.success(res.user.active ? "تم تفعيل حساب الموظف بنجاح" : "تم تعطيل حساب الموظف");
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر تحديث حالة الحساب."));
    },
  });

  const resetPassword = useMutation({
    mutationFn: (id: string) =>
      apiRequest<PasswordResult>(`/dashboard/staff/${id}/reset-password`, { method: "POST" }),
    onSuccess: (result) => {
      setConfirmAction(null);
      setCopied(false);
      setOneTimeSecret({ email: result.user.email, password: result.temporaryPassword });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast.success("تم إنشاء كلمة مرور مؤقتة جديدة");
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر إعادة تعيين كلمة المرور."));
    },
  });

  const [validationError, setValidationError] = useState("");
  const [confirmAction, setConfirmAction] = useState<{ type: "disable" | "reset"; member: StaffUser } | null>(null);

  if (!canView) {
    return <>
      <PageTitle eyebrow="إدارة الفريق" title="الموظفون والصلاحيات" />
      <div className="page-error" role="alert">
        <span><ShieldAlert /> هذه الصفحة متاحة لمدير الحساب فقط.</span>
      </div>
    </>;
  }

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit) return;
    setValidationError("");
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setValidationError("يرجى إدخال اسم الموظف (حرفين على الأقل).");
      return;
    }
    if (!trimmedEmail) {
      setValidationError("يرجى إدخال البريد الإلكتروني للموظف.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setValidationError("صيغة البريد الإلكتروني غير صحيحة (مثال: staff@example.com).");
      return;
    }
    createStaff.mutate({
      name: trimmedName,
      email: trimmedEmail,
      roleId: selectedRoleId || null,
    });
  };

  const copyPassword = async () => {
    if (!oneTimeSecret) return;
    try {
      await navigator.clipboard.writeText(oneTimeSecret.password);
      setCopied(true);
      toast.success("تم نسخ كلمة المرور المؤقتة");
    } catch {
      setCopied(false);
      toast.error("تعذر نسخ كلمة المرور");
    }
  };

  const actionError = createStaff.error || toggleStatus.error || resetPassword.error || changeStaffRole.error;
  const displayedError = validationError || (actionError ? friendlyError(actionError, "تعذر تنفيذ العملية. يرجى المحاولة مرة أخرى.") : "");
  const members = query.data?.users ?? [];
  const activeCount = members.filter((m) => m.active).length;

  return <>
    <PageTitle
      eyebrow="إدارة الفريق"
      title="الموظفون والصلاحيات"
      action={
        <div className="page-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => ({
              fileName: "تقرير-الموظفين",
              title: "تقرير فريق العمل والصلاحيات",
              kpis: [
                { label: "إجمالي الحسابات", value: members.length.toLocaleString("ar-EG"), tone: "indigo" },
                { label: "حسابات مفعلة", value: activeCount.toLocaleString("ar-EG"), tone: "emerald" },
                { label: "حسابات معطلة", value: (members.length - activeCount).toLocaleString("ar-EG"), tone: "rose" },
              ],
              tables: [{
                title: "قائمة الموظفين",
                columns: [
                  { header: "الاسم" },
                  { header: "البريد الإلكتروني" },
                  { header: "الدور الوظيفي", align: "center" },
                  { header: "الحالة", align: "center" },
                ],
                rows: members.map((m) => [
                  m.name,
                  m.email,
                  getDisplayRoleLabel(m),
                  m.active ? "مفعل" : "معطل",
                ]),
              }],
            })}
          />
          <RefreshButton
            isFetching={query.isFetching || rolesQuery.isFetching}
            onRefresh={() => {
              void query.refetch();
              void rolesQuery.refetch();
            }}
          />
        </div>
      }
    />
    <p className="orders-explain">
      أضف حسابات مستقلة للموظفين وعيّن لكل موظف الدور الوظيفي المناسب الذي يحدد الأقسام المتاحة له.
    </p>

    {oneTimeSecret && (
      <div className="secret-banner" role="status">
        <div>
          <strong>كلمة المرور المؤقتة للحساب {oneTimeSecret.email}</strong>
          <p>تظهر هذه الكلمة مرة واحدة فقط. شاركها بأمان مع الموظف، وسيُطلب منه تغييرها فور أول تسجيل دخول.</p>
          <code dir="ltr">{oneTimeSecret.password}</code>
        </div>
        <div className="secret-actions">
          <button type="button" className="primary" onClick={copyPassword}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "تم النسخ" : "نسخ كلمة المرور"}
          </button>
          <button type="button" className="secondary" onClick={() => setOneTimeSecret(null)}>
            إخفاء
          </button>
        </div>
      </div>
    )}

    <div className="staff-layout">
      {canEdit && (
        <form className="ordering-settings-card settings-panel staff-create-card" onSubmit={submitCreate} noValidate>
          <div className="settings-card-head">
            <div className="audit-actor">
              <span className="audit-action-icon tone-teal" aria-hidden="true"><UserPlus /></span>
              <div>
                <h3>إضافة موظف جديد</h3>
                <p>يُنشأ الحساب بكلمة مرور مؤقتة لمرة واحدة مع تعيين الدور.</p>
              </div>
            </div>
          </div>

          <fieldset className="form-fieldset" disabled={createStaff.isPending}>
          <label>الاسم
            <input value={name} onChange={(e) => { setValidationError(""); setName(e.target.value); }} required minLength={2} maxLength={100} placeholder="مثال: أحمد علي" />
          </label>
          <label>البريد الإلكتروني
            <input dir="ltr" type="email" spellCheck={false} value={email} onChange={(e) => { setValidationError(""); setEmail(e.target.value); }} required placeholder="staff@example.com" />
          </label>
          <label>الدور الوظيفي (الصلاحية)
            <select
              value={selectedRoleId}
              onChange={(e) => { setValidationError(""); setSelectedRoleId(e.target.value); }}
            >
              <option value="">محرر (الصلاحيات الافتراضية)</option>
              {roles.map((role) => (
                <option key={role._id} value={role._id}>{role.name}</option>
              ))}
            </select>
            <div className="staff-role-chips">
              {SECTION_DEFINITIONS.filter((s) => (activePerms[s.key] ?? "none") !== "none").map((s) => (
                <span key={s.key} className={`role-chip ${activePerms[s.key] === "edit" ? "edit" : "view"}`}>
                  {s.label}{activePerms[s.key] === "edit" ? " ✎" : ""}
                </span>
              ))}
            </div>
            <small className="staff-role-hint">✎ = عرض وتعديل · بدون علامة = عرض فقط</small>
          </label>
          </fieldset>

          {displayedError && (
            <div className="status-message error" role="alert">
              <AlertCircle aria-hidden="true" /><span>{displayedError}</span>
            </div>
          )}

          <button className="primary settings-submit" disabled={createStaff.isPending}>
            {createStaff.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ إنشاء الحساب…</> : "إنشاء حساب موظف"}
          </button>
        </form>
      )}

      <div className="staff-list-column">
        <div className="staff-list-head">
          <h3>حسابات الفريق</h3>
          {query.data && (
            <span className="tag-pill tone-teal">{members.length} حساب · {activeCount} نشط</span>
          )}
        </div>

        {query.isLoading && <Skeleton variant="staff" />}
        {query.isError && (
          <div className="page-error">
            تعذر تحميل قائمة الموظفين. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
          </div>
        )}

        {query.data && (
          <div className="order-list">
            {members.map((member) => {
              const isMemberAdmin = member.role === "owner" || member.role === "super-admin";
              const statusTone = member.active ? "emerald" : "rose";
              const avatarTone = !member.active ? "rose" : isMemberAdmin ? "teal" : member.customRoleName ? "violet" : "indigo";
              const memberRoleLabel = getDisplayRoleLabel(member);
              return (
                <article key={member._id} className={`order-card staff-member-card tone-${statusTone}`}>
                  <header className="staff-member-head">
                    <div className="audit-actor">
                      <span className={`staff-avatar tone-${avatarTone}`} aria-hidden="true">
                        {initialsFor(member.name)}
                      </span>
                      <div>
                        <strong>{member.name}</strong>
                        <small dir="ltr">{member.email}</small>
                      </div>
                    </div>
                    <div className="staff-badges">
                      <span className={`tag-pill ${isMemberAdmin ? "tone-teal" : member.customRoleName ? "tone-violet" : "tone-indigo"}`}>
                        <Shield aria-hidden="true" />
                        {memberRoleLabel}
                      </span>
                      <span className={`tag-pill tone-${statusTone}`}>
                        {member.active ? "نشط" : "معطّل"}
                      </span>
                      {member.mustChangePassword && (
                        <span className="tag-pill tone-amber">بانتظار تغيير كلمة المرور</span>
                      )}
                    </div>
                  </header>

                  <footer className="staff-member-foot">
                    <small>
                      {member.createdAt
                        ? `أُضيف في ${new Date(member.createdAt).toLocaleDateString("ar-EG", { dateStyle: "medium" })}`
                        : ""}
                    </small>
                    {member.role === "editor" && canEdit && (
                      <div className="staff-member-actions">
                        {roles.length > 0 && (
                          <select
                            className="staff-role-select"
                            aria-label={`تغيير دور ${member.name}`}
                            value={member.customRoleId || ""}
                            disabled={changeStaffRole.isPending}
                            onChange={(e) => {
                              changeStaffRole.reset();
                              changeStaffRole.mutate({
                                id: member._id,
                                roleId: e.target.value || null,
                              });
                            }}
                          >
                            <option value="">محرر (افتراضي)</option>
                            {roles.map((r) => (
                              <option key={r._id} value={r._id}>{r.name}</option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          className="secondary small-button"
                          disabled={resetPassword.isPending}
                          onClick={() => { resetPassword.reset(); setConfirmAction({ type: "reset", member }); }}
                        >
                          <KeyRound /> إعادة تعيين كلمة المرور
                        </button>
                        <button
                          type="button"
                          className={member.active ? "order-cancel-btn small-button" : "primary small-button"}
                          disabled={toggleStatus.isPending}
                          onClick={() => {
                            toggleStatus.reset();
                            if (member.active) {
                              setConfirmAction({ type: "disable", member });
                            } else {
                              toggleStatus.mutate({ id: member._id, active: true });
                            }
                          }}
                        >
                          {member.active ? <><UserX /> تعطيل الحساب</> : <><UserCheck /> تفعيل الحساب</>}
                        </button>
                      </div>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>

    {confirmAction && (
      <ConfirmDialog
        title={confirmAction.type === "disable" ? "تعطيل حساب الموظف" : "إعادة تعيين كلمة المرور"}
        message={
          confirmAction.type === "disable"
            ? `هل أنت متأكد من تعطيل حساب «${confirmAction.member.name}»؟ سيتم تسجيل خروجه فورًا ولن يتمكن من الدخول للوحة التحكم.`
            : `هل أنت متأكد من إعادة تعيين كلمة المرور لحساب «${confirmAction.member.name}»؟ سيتم إبطال كلمة المرور الحالية وتسجيل خروجه فورًا.`
        }
        confirmLabel={confirmAction.type === "disable" ? "تأكيد التعطيل" : "إعادة التعيين"}
        pendingLabel={confirmAction.type === "disable" ? "جارٍ التعطيل…" : "جارٍ إعادة التعيين…"}
        pending={confirmAction.type === "disable" ? toggleStatus.isPending : resetPassword.isPending}
        error={
          confirmAction.type === "disable"
            ? (toggleStatus.isError ? friendlyError(toggleStatus.error, "تعذر تعطيل الحساب.") : undefined)
            : (resetPassword.isError ? friendlyError(resetPassword.error, "تعذر إعادة تعيين كلمة المرور.") : undefined)
        }
        onConfirm={() => {
          if (confirmAction.type === "disable") {
            toggleStatus.mutate({ id: confirmAction.member._id, active: false });
          } else {
            resetPassword.mutate(confirmAction.member._id);
          }
        }}
        onCancel={() => {
          toggleStatus.reset();
          resetPassword.reset();
          setConfirmAction(null);
        }}
      />
    )}
  </>;
}
