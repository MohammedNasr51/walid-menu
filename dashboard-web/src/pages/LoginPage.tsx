import { useState, type FormEvent } from "react";
import { apiRequest } from "../api/client";

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState("owner@waleed-menu.demo");
  const [password, setPassword] = useState("WaleedDemo123!");
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await apiRequest("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      onSuccess();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تسجيل الدخول");
    }
  };

  return <div className="login" dir="rtl"><section>
    <img src="/logo.png" alt="وليد الطنطاوي" /><span>لوحة إدارة المنيو الرقمية</span><h1>أهلاً بعودتك</h1><p>حدّث منتجاتك وانشر قائمتك في دقائق.</p>
    <form onSubmit={submit}><label>البريد الإلكتروني<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" /></label><label>كلمة المرور<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" /></label>{error && <div className="error">{error}</div>}<button>تسجيل الدخول</button></form>
    <small>بيانات الدخول التجريبية مُعبأة مسبقاً</small>
  </section><aside><div><span>منيو أجمل. إدارة أسهل.</span><h2>كل ما تحتاجه لإدارة تجربة عميلك.</h2><p>تحكم في المنتجات والأسعار والتوفر والهوية من مكان واحد.</p></div></aside></div>;
}
