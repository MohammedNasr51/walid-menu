import { useState, type FormEvent } from "react";
import { LuKeyRound as KeyRound, LuLogOut as LogOut } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle } from "../components/PageTitle";
import type { User } from "../types";

const roleLabel = (role: string) => (role === "owner" ? "المدير" : role === "editor" ? "محرر" : role);

export function AccountPage({ user }: { user: User }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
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
    setStatus(null);
    if (newPassword.length < 8) {
      setStatus({ type: "error", text: "يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ type: "error", text: "كلمتا المرور الجديدتان غير متطابقتين." });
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
      setStatus({ type: "success", text: "تم تحديث كلمة المرور بنجاح." });
    } catch (reason) {
      setStatus({
        type: "error",
        text: reason instanceof Error ? reason.message : "تعذر تحديث كلمة المرور.",
      });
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
        <span>{roleLabel(user.role)}</span>
        <button className="secondary" onClick={() => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload())}>
          <LogOut /> تسجيل الخروج
        </button>
      </div>

      <form className="ordering-settings-card" onSubmit={submitPassword}>
        <h3><KeyRound /> تغيير كلمة المرور</h3>
        <label>كلمة المرور الحالية
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
        </label>
        <label>كلمة المرور الجديدة
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
        </label>
        <label>تأكيد كلمة المرور الجديدة
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
        </label>
        {status && <div className={`status-message ${status.type}`}>{status.text}</div>}
        <button className="primary" disabled={pending}>
          {pending ? "جارٍ التحديث..." : "تحديث كلمة المرور"}
        </button>
      </form>
    </div>
  </>;
}
