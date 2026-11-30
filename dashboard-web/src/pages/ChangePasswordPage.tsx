import { useState, type FormEvent } from "react";
import { LuKeyRound as KeyRound, LuLogOut as LogOut } from "react-icons/lu";
import { apiRequest } from "../api/client";
import type { User } from "../types";

type Props = { user: User; onSuccess: () => void };

export function ChangePasswordPage({ user, onSuccess }: Props) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("كلمتا المرور الجديدتان غير متطابقتين.");
      return;
    }
    setPending(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      onSuccess();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تحديث كلمة المرور.");
    } finally {
      setPending(false);
    }
  };

  const logout = () => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload());

  return (
    <div className="login" dir="rtl">
      <section>
        <img src="/logo.png" alt="وليد الطنطاوي" />
        <span>تأمين الحساب</span>
        <h1>تغيير كلمة المرور المؤقتة</h1>
        <p>مرحباً {user.name}، يُرجى تعيين كلمة مرور جديدة قبل الدخول إلى لوحة التحكم.</p>
        <form onSubmit={submit}>
          <label>
            كلمة المرور المؤقتة الحالية
            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </label>
          <label>
            كلمة المرور الجديدة (8 أحرف على الأقل)
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
          </label>
          <label>
            تأكيد كلمة المرور الجديدة
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
          </label>
          {error && <div className="error" role="alert">{error}</div>}
          <button disabled={pending}>
            <KeyRound /> {pending ? "جارٍ الحفظ..." : "حفظ كلمة المرور والدخول"}
          </button>
        </form>
        <button type="button" className="secondary" style={{ marginTop: 14, width: "100%", justifyContent: "center" }} onClick={logout}>
          <LogOut /> تسجيل الخروج
        </button>
      </section>
      <aside>
        <div>
          <span>حماية حسابات الفريق</span>
          <h2>كلمة مرور خاصة بكل موظف.</h2>
          <p>تساعد كلمة المرور الخاصة في توثيق سجل النشاط وحماية إعدادات المنيو والطلبات.</p>
        </div>
      </aside>
    </div>
  );
}
