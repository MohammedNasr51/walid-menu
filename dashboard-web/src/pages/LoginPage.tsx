import { useState, type FormEvent } from "react";
import {
  LuCircleAlert as AlertCircle,
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { enterDemoMode } from "../demo/demoSandbox";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("يرجى إدخال البريد الإلكتروني.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("صيغة البريد الإلكتروني غير صحيحة (مثال: name@example.com).");
      return;
    }
    if (!password) {
      setError("يرجى إدخال كلمة المرور.");
      return;
    }

    setPending(true);
    try {
      await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      onSuccess();
    } catch (reason) {
      setError(
        friendlyError(
          reason,
          "تعذر تسجيل الدخول. تأكد من البريد الإلكتروني وكلمة المرور.",
        ),
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="login" dir="rtl">
      <section>
        <img src="/logo.png" alt="وليد الطنطاوي" width={100} height={100} />
        <span>لوحة إدارة المنيو الرقمية</span>
        <h1>أهلاً بعودتك</h1>
        <p>حدّث منتجاتك وانشر قائمتك في دقائق.</p>
        <form onSubmit={submit} noValidate>
          <label>
            البريد الإلكتروني
            <input
              name="email"
              value={email}
              onChange={(event) => {
                setError("");
                setEmail(event.target.value);
              }}
              type="email"
              dir="ltr"
              autoComplete="email"
              spellCheck={false}
              placeholder="name@example.com"
            />
          </label>
          <label>
            كلمة المرور
            <div className="login-password-wrap">
              <input
                name="password"
                value={password}
                onChange={(event) => {
                  setError("");
                  setPassword(event.target.value);
                }}
                type={showPassword ? "text" : "password"}
                dir="ltr"
                autoComplete="current-password"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="login-password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                title={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
          </label>
          {error && (
            <div className="form-error" role="alert">
              <AlertCircle aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          <button disabled={pending}>
            {pending ? "جارٍ تسجيل الدخول…" : "تسجيل الدخول"}
          </button>
        </form>
        <div className="login-demo-box">
          <div className="login-demo-divider">
            <span>أو للاستعراض السريع</span>
          </div>
          <button
            type="button"
            className="login-demo-btn"
            onClick={() => {
              enterDemoMode();
              onSuccess();
            }}
          >
            <Sparkles aria-hidden="true" />
            جرّب لوحة التحكم (وضع تجريبي تفاعلي)
          </button>
          <small>
            جرّب الإضافة والتعديل والأدوار بحرية كاملة — لا يؤثر على قاعدة
            البيانات الفعلية.
          </small>
        </div>
      </section>
      <aside>
        <div>
          <span>منيو أجمل. إدارة أسهل.</span>
          <h2>كل ما تحتاجه لإدارة تجربة عميلك.</h2>
          <p>تحكم في المنتجات والأسعار والتوفر والهوية من مكان واحد.</p>
        </div>
      </aside>
    </div>
  );
}
