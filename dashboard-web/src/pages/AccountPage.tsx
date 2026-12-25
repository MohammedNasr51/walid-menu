import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { LuCircleAlert as AlertCircle, LuKeyRound as KeyRound, LuLoaderCircle as LoaderCircle, LuLogOut as LogOut } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { PageTitle } from "../components/PageTitle";
import { getDisplayRoleLabel } from "../permissions";
import type { User } from "../types";

export function AccountPage({ user }: { user: User }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const initials = (user.name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase() || "؟";

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!currentPassword) {
      setError("يرجى إدخال كلمة المرور الحالية.");
      return;
    }
    if (newPassword.length < 8) {
      setError("يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("يجب اختيار كلمة مرور جديدة مختلفة عن كلمة المرور الحالية.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("كلمتا المرور الجديدتان غير متطابقتين. تأكد من كتابتهما بنفس الشكل.");
      return;
    }
    setPending(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("تم تحديث كلمة المرور بنجاح");
    } catch (reason) {
      const msg = friendlyError(reason, "تعذر تحديث كلمة المرور. يرجى المحاولة مرة أخرى.");
      setError(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  };

  return <>
    <PageTitle eyebrow="إعداداتك" title="الحساب" />
    <div className="account-grid">
      <div className="account">
        <div className="avatar">{initials}</div>
        <h2>{user.name}</h2>
        <p dir="ltr">{user.email}</p>
        <span>{getDisplayRoleLabel(user)}</span>
        <button className="secondary" onClick={() => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload())}>
          <LogOut /> تسجيل الخروج
        </button>
      </div>

      <form className="ordering-settings-card" onSubmit={submitPassword} noValidate>
        <h3><KeyRound /> تغيير كلمة المرور</h3>
        <fieldset className="form-fieldset" disabled={pending}>
        <label>كلمة المرور الحالية
          <input type="password" value={currentPassword} onChange={(e) => { setError(""); setCurrentPassword(e.target.value); }} required />
        </label>
        <label>كلمة المرور الجديدة
          <input type="password" value={newPassword} onChange={(e) => { setError(""); setNewPassword(e.target.value); }} required minLength={8} />
        </label>
        <label>تأكيد كلمة المرور الجديدة
          <input type="password" value={confirmPassword} onChange={(e) => { setError(""); setConfirmPassword(e.target.value); }} required minLength={8} />
        </label>
        </fieldset>
        {error && (
          <div className="status-message error" role="alert">
            <AlertCircle aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <button className="primary" disabled={pending}>
          {pending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ التحديث…</> : "تحديث كلمة المرور"}
        </button>
      </form>
    </div>
  </>;
}
