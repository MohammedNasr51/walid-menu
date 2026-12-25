import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { LuCircleAlert as AlertCircle, LuKeyRound as KeyRound, LuLoaderCircle as LoaderCircle, LuLogOut as LogOut } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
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
    if (!currentPassword) {
      setError("يرجى إدخال كلمة المرور المؤقتة الحالية.");
      return;
    }
    if (newPassword.length < 8) {
      setError("يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("يجب اختيار كلمة مرور جديدة مختلفة عن كلمة المرور المؤقتة.");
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
      toast.success("تم تحديث كلمة المرور بنجاح");
      onSuccess();
    } catch (reason) {
      const msg = friendlyError(reason, "تعذر تحديث كلمة المرور. يرجى المحاولة مرة أخرى.");
      setError(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  };

  const logout = () => apiRequest("/auth/logout", { method: "POST" }).then(() => window.location.reload());

  return (
    <div className="login" dir="rtl">
      <section>
        <img src="/logo.png" alt="وليد الطنطاوي" width={64} height={64} />
        <span>تأمين الحساب</span>
        <h1>تغيير كلمة المرور المؤقتة</h1>
        <p>مرحباً {user.name}، يُرجى تعيين كلمة مرور جديدة قبل الدخول إلى لوحة التحكم.</p>
        <form onSubmit={submit} noValidate>
          <fieldset className="form-fieldset" disabled={pending}>
          <label>
            كلمة المرور المؤقتة الحالية
            <input type="password" value={currentPassword} onChange={(e) => { setError(""); setCurrentPassword(e.target.value); }} required />
          </label>
          <label>
            كلمة المرور الجديدة (8 أحرف على الأقل)
            <input type="password" value={newPassword} onChange={(e) => { setError(""); setNewPassword(e.target.value); }} required minLength={8} />
          </label>
          <label>
            تأكيد كلمة المرور الجديدة
            <input type="password" value={confirmPassword} onChange={(e) => { setError(""); setConfirmPassword(e.target.value); }} required minLength={8} />
          </label>
          </fieldset>
          {error && <div className="form-error" role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div>}
          <button disabled={pending}>
            {pending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : <><KeyRound aria-hidden="true" /> حفظ كلمة المرور والدخول</>}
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
