import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuCopy as Copy, LuKeyRound as KeyRound, LuShieldAlert as ShieldAlert, LuUserCheck as UserCheck, LuUserPlus as UserPlus, LuUserX as UserX } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { StaffUser, User } from "../types";

type StaffResponse = { users: StaffUser[] };
type PasswordResult = { user: StaffUser; temporaryPassword: string };

const roleLabel = (role: string) => (role === "owner" ? "المدير" : role === "editor" ? "محرر" : role);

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["staff"] }),
  });

  const resetPassword = useMutation({
    mutationFn: (id: string) =>
      apiRequest<PasswordResult>(`/dashboard/staff/${id}/reset-password`, { method: "POST" }),
    onSuccess: (result) => {
      setCopied(false);
      setOneTimeSecret({ email: result.user.email, password: result.temporaryPassword });
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });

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
    createStaff.mutate({ name, email });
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
            <Copy /> {copied ? "تم النسخ" : "نسخ كلمة المرور"}
          </button>
          <button type="button" className="secondary" onClick={() => setOneTimeSecret(null)}>
            إخفاء
          </button>
        </div>
      </div>
    )}

    <form className="ordering-settings-card staff-form" onSubmit={submitCreate}>
      <h3><UserPlus /> إضافة محرر جديد</h3>
      <div className="two">
        <label>الاسم
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} placeholder="مثال: أحمد علي" />
        </label>
        <label>البريد الإلكتروني
          <input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="staff@example.com" />
        </label>
      </div>
      <button className="primary" disabled={createStaff.isPending}>
        {createStaff.isPending ? "جارٍ إنشاء الحساب..." : "إنشاء حساب محرر"}
      </button>
    </form>

    {actionError && (
      <div className="status-message error" role="alert">
        {actionError instanceof Error ? actionError.message : "تعذر تنفيذ العملية."}
      </div>
    )}

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل قائمة الموظفين. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <div className="order-list">
        {query.data.users.map((member) => (
          <article key={member._id} className="order-card staff-card">
            <header>
              <div>
                <strong>{member.name}</strong>
                <small dir="ltr">{member.email}</small>
              </div>
              <div className="staff-badges">
                <span className="badge-role">{roleLabel(member.role)}</span>
                <span className={member.active ? "badge-active" : "badge-disabled"}>
                  {member.active ? "نشط" : "معطّل"}
                </span>
                {member.mustChangePassword && (
                  <span className="badge-warn">بانتظار تغيير كلمة المرور</span>
                )}
              </div>
            </header>

            <footer>
              <small>
                {member.createdAt ? `أُضيف في ${new Date(member.createdAt).toLocaleString("ar-EG")}` : ""}
              </small>
              {member.role === "editor" && (
                <div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={resetPassword.isPending}
                    onClick={() => resetPassword.mutate(member._id)}
                  >
                    <KeyRound /> إعادة تعيين كلمة المرور
                  </button>
                  <button
                    type="button"
                    className={member.active ? "danger" : "primary"}
                    disabled={toggleStatus.isPending}
                    onClick={() => toggleStatus.mutate({ id: member._id, active: !member.active })}
                  >
                    {member.active ? <><UserX /> تعطيل الحساب</> : <><UserCheck /> تفعيل الحساب</>}
                  </button>
                </div>
              )}
            </footer>
          </article>
        ))}
      </div>
    )}
  </>;
}
