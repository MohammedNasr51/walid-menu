import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LuCheck as Check,
  LuCircleAlert as AlertCircle,
  LuCopy as Copy,
  LuKeyRound as KeyRound,
  LuShield as Shield,
  LuShieldAlert as ShieldAlert,
  LuUserCheck as UserCheck,
  LuUserPlus as UserPlus,
  LuUserX as UserX,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { StaffUser, User } from "../types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type StaffResponse = { users: StaffUser[] };
type PasswordResult = { user: StaffUser; temporaryPassword: string };

const roleLabel = (role: string) => (role === "owner" ? "المدير" : role === "editor" ? "محرر" : role);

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
  const isOwner = user.role === "owner";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [oneTimeSecret, setOneTimeSecret] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const query = useQuery<StaffResponse>({
    queryKey: ["staff"],
    queryFn: () => apiRequest("/dashboard/staff"),
    enabled: isOwner,
  });

  const createStaff = useMutation({
    mutationFn: (payload: { name: string; email: string }) =>
      apiRequest<PasswordResult>("/dashboard/staff", {
        method: "POST",
        body: JSON.stringify({ ...payload, role: "editor" }),
      }),
    onSuccess: (result) => {
      setName("");
      setEmail("");
      setCopied(false);
      setOneTimeSecret({ email: result.user.email, password: result.temporaryPassword });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiRequest<{ user: StaffUser }>(`/dashboard/staff/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      }),
    onSuccess: () => {
      setConfirmAction(null);
      queryClient.invalidateQueries({ queryKey: ["staff"] });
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
    },
  });

  const [validationError, setValidationError] = useState("");
  const [confirmAction, setConfirmAction] = useState<{ type: "disable" | "reset"; member: StaffUser } | null>(null);

  if (!isOwner) {
    return <>
      <PageTitle eyebrow="إدارة الفريق" title="الموظفون والصلاحيات" />
      <div className="page-error" role="alert">
        <span><ShieldAlert /> هذه الصفحة متاحة لمدير الحساب فقط.</span>
      </div>
    </>;
  }

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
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
    createStaff.mutate({ name: trimmedName, email: trimmedEmail });
  };

  const copyPassword = async () => {
    if (!oneTimeSecret) return;
    try {
      await navigator.clipboard.writeText(oneTimeSecret.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const actionError = createStaff.error || toggleStatus.error || resetPassword.error;
  const displayedError = validationError || (actionError ? friendlyError(actionError, "تعذر تنفيذ العملية. يرجى المحاولة مرة أخرى.") : "");
  const members = query.data?.users ?? [];
  const activeCount = members.filter((m) => m.active).length;

  return <>
    <PageTitle eyebrow="إدارة الفريق" title="الموظفون والصلاحيات" />
    <p className="orders-explain">
      أضف حسابات مستقلة للموظفين بدور «محرر» لإدارة المنيو والطلبات دون السماح لهم بإدارة الموظفين أو تغيير رقم واتساب.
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
      <form className="ordering-settings-card settings-panel staff-create-card" onSubmit={submitCreate} noValidate>
        <div className="settings-card-head">
          <div className="audit-actor">
            <span className="audit-action-icon tone-teal" aria-hidden="true"><UserPlus /></span>
            <div>
              <h3>إضافة محرر جديد</h3>
              <p>يُنشأ الحساب بكلمة مرور مؤقتة لمرة واحدة.</p>
            </div>
          </div>
        </div>

        <label>الاسم
          <input value={name} onChange={(e) => { setValidationError(""); setName(e.target.value); }} required minLength={2} maxLength={100} placeholder="مثال: أحمد علي" />
        </label>
        <label>البريد الإلكتروني
          <input dir="ltr" type="email" value={email} onChange={(e) => { setValidationError(""); setEmail(e.target.value); }} required placeholder="staff@example.com" />
        </label>

        {displayedError && (
          <div className="status-message error" role="alert">
            <AlertCircle aria-hidden="true" /><span>{displayedError}</span>
          </div>
        )}

        <button className="primary settings-submit" disabled={createStaff.isPending}>
          {createStaff.isPending ? "جارٍ إنشاء الحساب..." : "إنشاء حساب محرر"}
        </button>
      </form>

      <div className="staff-list-column">
        <div className="staff-list-head">
          <h3>حسابات الفريق</h3>
          {query.data && (
            <span className="tag-pill tone-teal">{members.length} حساب · {activeCount} نشط</span>
          )}
        </div>

        {query.isLoading && <Skeleton />}
        {query.isError && (
          <div className="page-error">
            تعذر تحميل قائمة الموظفين. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
          </div>
        )}

        {query.data && (
          <div className="order-list">
            {members.map((member) => {
              const isMemberOwner = member.role === "owner";
              const statusTone = member.active ? "emerald" : "rose";
              const avatarTone = !member.active ? "rose" : isMemberOwner ? "teal" : "indigo";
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
                      <span className={`tag-pill ${isMemberOwner ? "tone-teal" : "tone-indigo"}`}>
                        {isMemberOwner && <Shield aria-hidden="true" />}
                        {roleLabel(member.role)}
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
                    {member.role === "editor" && (
                      <div className="staff-member-actions">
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
