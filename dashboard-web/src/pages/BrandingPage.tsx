import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuCircleAlert as AlertCircle, LuCircleCheck as CheckCircle2, LuImageUp as ImageUp, LuSparkles as Sparkles } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { LocalizedText } from "../types";

type Branding = {
  businessName: LocalizedText;
  slogan: LocalizedText;
  logo: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  arabicFont: string;
  englishFont: string;
  cardStyle: "soft" | "rounded" | "minimal";
  layout: "grid" | "list";
  showProductImages: boolean;
};

const defaultBranding: Branding = {
  businessName: { ar: "", en: "" }, slogan: { ar: "", en: "" }, logo: "/logo.png",
  primaryColor: "#186462", secondaryColor: "#cd914d", backgroundColor: "#fbf7ef",
  arabicFont: "Cairo", englishFont: "Inter", cardStyle: "soft", layout: "grid", showProductImages: true,
};

export function BrandingPage() {
  const queryClient = useQueryClient();
  const query = useQuery<Branding>({ queryKey: ["branding"], queryFn: () => apiRequest("/dashboard/branding") });
  const [branding, setBranding] = useState<Branding>(defaultBranding);
  const [fileError, setFileError] = useState("");
  const [validationError, setValidationError] = useState("");
  const save = useMutation({
    mutationFn: (body: Branding) => apiRequest<Branding>("/dashboard/branding", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (saved) => { setBranding(saved); queryClient.setQueryData(["branding"], saved); },
  });

  useEffect(() => {
    if (query.data) setBranding({ ...defaultBranding, ...query.data });
  }, [query.data]);

  if (query.isLoading) return <Skeleton />;
  if (query.isError) return <div className="page-error"><b>تعذر تحميل إعدادات الهوية</b><button className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button></div>;

  const update = <K extends keyof Branding>(key: K, value: Branding[K]) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({ ...current, [key]: value }));
  };
  const updateText = (key: "businessName" | "slogan", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setBranding((current) => ({ ...current, [key]: { ...current[key], [language]: value } }));
  };

  const chooseLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setFileError("الملف المختار ليس صورة. يرجى اختيار صورة بصيغة PNG أو JPG أو WebP.");
    if (file.size > 1_500_000) return setFileError("حجم صورة الشعار كبير جدًا؛ يجب ألا يتجاوز 1.5 ميجابايت.");
    const reader = new FileReader();
    reader.onload = () => { setFileError(""); update("logo", String(reader.result)); };
    reader.readAsDataURL(file);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError("");
    if (!branding.businessName.ar.trim()) {
      setValidationError("يرجى إدخال اسم النشاط بالعربية.");
      return;
    }
    if (!branding.businessName.en.trim()) {
      setValidationError("يرجى إدخال اسم النشاط بالإنجليزية.");
      return;
    }
    save.mutate(branding);
  };
  const previewFont = branding.arabicFont || "Cairo";
  const formError = validationError || (save.isError ? friendlyError(save.error, "تعذر حفظ إعدادات الهوية. يرجى المحاولة مرة أخرى.") : "");

  return <><PageTitle eyebrow="مظهر علامتك" title="الهوية والتصميم" /><div className="editor identity-editor">
    <form onSubmit={submit} noValidate>
      <h3>بيانات النشاط</h3>
      <div className="two"><label>الاسم بالعربية<input value={branding.businessName.ar} onChange={(event) => updateText("businessName", "ar", event.target.value)} required /></label><label>English name<input dir="ltr" value={branding.businessName.en} onChange={(event) => updateText("businessName", "en", event.target.value)} required /></label></div>
      <div className="two"><label>الشعار التعريفي بالعربية<input value={branding.slogan.ar} onChange={(event) => updateText("slogan", "ar", event.target.value)} /></label><label>English slogan<input dir="ltr" value={branding.slogan.en} onChange={(event) => updateText("slogan", "en", event.target.value)} /></label></div>

      <h3>الشعار والألوان</h3>
      <div className="logo-field"><img src={branding.logo || "/logo.png"} alt="معاينة الشعار" /><div><label className="upload-button"><ImageUp /> اختيار صورة<input type="file" accept="image/*" onChange={chooseLogo} /></label><small>PNG أو JPG أو WebP، بحد أقصى 1.5 ميجابايت</small></div></div>
      {fileError && <div className="form-error" role="alert"><AlertCircle aria-hidden="true" /><span>{fileError}</span></div>}
      <label>رابط الشعار أو مساره<input dir="ltr" value={branding.logo} onChange={(event) => update("logo", event.target.value)} placeholder="/logo.png" /></label>
      <div className="three color-fields"><label>اللون الرئيسي<input type="color" value={branding.primaryColor} onChange={(event) => update("primaryColor", event.target.value)} /><small>{branding.primaryColor}</small></label><label>اللون المساعد<input type="color" value={branding.secondaryColor} onChange={(event) => update("secondaryColor", event.target.value)} /><small>{branding.secondaryColor}</small></label><label>لون الخلفية<input type="color" value={branding.backgroundColor} onChange={(event) => update("backgroundColor", event.target.value)} /><small>{branding.backgroundColor}</small></label></div>

      <h3>أسلوب العرض</h3>
      <label>شكل البطاقات<select value={branding.cardStyle} onChange={(event) => update("cardStyle", event.target.value as Branding["cardStyle"])}><option value="soft">ناعم</option><option value="rounded">دائري</option><option value="minimal">بسيط</option></select></label>
      <div className="two"><label>الخط العربي<select value={branding.arabicFont} onChange={(event) => update("arabicFont", event.target.value)}><option value="Cairo">Cairo</option><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option></select></label><label>English font<select value={branding.englishFont} onChange={(event) => update("englishFont", event.target.value)}><option value="Inter">Inter</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option></select></label></div>
      <label className="check-field identity-check"><input type="checkbox" checked={branding.showProductImages} onChange={(event) => update("showProductImages", event.target.checked)} /> عرض صور المنتجات</label>
      {save.isSuccess && <div className="status-message success"><CheckCircle2 /> تم حفظ إعدادات الهوية بنجاح.</div>}
      {formError && <div className="status-message error" role="alert"><AlertCircle aria-hidden="true" /><span>{formError}</span></div>}
      <button className="primary identity-save" disabled={save.isPending}>{save.isPending ? "جاري الحفظ…" : "حفظ التغييرات"}</button>
    </form>

    <div className="preview"><span>معاينة حية</span><div className={`identity-preview card-${branding.cardStyle}`} style={{ background: branding.backgroundColor, fontFamily: previewFont }}>
      <img src={branding.logo || "/logo.png"} alt="" /><h2 style={{ color: branding.primaryColor }}>{branding.businessName.ar || "اسم النشاط"}</h2><p>{branding.slogan.ar || "الشعار التعريفي"}</p>
      <article>{branding.showProductImages && <div><Sparkles aria-hidden="true" /></div>}<b>بقلاوة مشكلة</b><strong style={{ color: branding.primaryColor }}>85 ج.م</strong></article>
    </div></div>
  </div></>;
}
