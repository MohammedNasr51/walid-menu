import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LuCircleAlert as AlertCircle,
  LuCircleCheck as CheckCircle2,
  LuInfo as Info,
  LuRotateCcw as RotateCcw,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ImageUploadField } from "../components/ImageUploadField";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { LocalizedText, User } from "../types";

type FooterSettings = {
  tagline: LocalizedText;
  note: LocalizedText;
  showLogo: boolean;
  showShareButton: boolean;
};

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
  showSmartBadges: boolean;
  footer: FooterSettings;
};

const defaultFooter: FooterSettings = {
  tagline: {
    ar: "حلويات ومخبوزات طازجة يومياً",
    en: "Fresh sweets & pastries crafted daily",
  },
  note: { ar: "", en: "" },
  showLogo: true,
  showShareButton: true,
};

const defaultBranding: Branding = {
  businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
  slogan: { ar: "حليها علينا", en: "Leave the sweetness to us" },
  logo: "/logo.png",
  primaryColor: "#186462",
  secondaryColor: "#cd914d",
  backgroundColor: "#fbf7ef",
  arabicFont: "Cairo",
  englishFont: "Inter",
  cardStyle: "soft",
  layout: "grid",
  showProductImages: true,
  showSmartBadges: true,
  footer: defaultFooter,
};

function mergeBranding(incoming?: Partial<Branding> | null): Branding {
  return {
    ...defaultBranding,
    ...(incoming ?? {}),
    businessName: { ...defaultBranding.businessName, ...(incoming?.businessName ?? {}) },
    slogan: { ...defaultBranding.slogan, ...(incoming?.slogan ?? {}) },
    footer: {
      ...defaultFooter,
      ...(incoming?.footer ?? {}),
      tagline: { ...defaultFooter.tagline, ...(incoming?.footer?.tagline ?? {}) },
      note: { ...defaultFooter.note, ...(incoming?.footer?.note ?? {}) },
    },
  };
}

export function BrandingPage({ user }: { user?: User }) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, "branding") : true;
  const query = useQuery<Branding>({ queryKey: ["branding"], queryFn: () => apiRequest("/dashboard/branding") });
  const [branding, setBranding] = useState<Branding>(defaultBranding);
  const [logoUploading, setLogoUploading] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [restoredNotice, setRestoredNotice] = useState("");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);

  const save = useMutation({
    mutationFn: (body: Branding) => apiRequest<Branding>("/dashboard/branding", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (saved) => {
      const merged = mergeBranding(saved);
      setBranding(merged);
      setRestoredNotice("");
      queryClient.setQueryData(["branding"], merged);
    },
  });

  useEffect(() => {
    if (query.data) setBranding(mergeBranding(query.data));
  }, [query.data]);

  if (query.isLoading) return <Skeleton />;
  if (query.isError) return <div className="page-error"><b>تعذر تحميل إعدادات الهوية</b><button className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button></div>;

  const update = <K extends keyof Branding>(key: K, value: Branding[K]) => {
    save.reset();
    setValidationError("");
    setRestoredNotice("");
    setBranding((current) => ({ ...current, [key]: value }));
  };
  const updateText = (key: "businessName" | "slogan", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setRestoredNotice("");
    setBranding((current) => ({ ...current, [key]: { ...current[key], [language]: value } }));
  };
  const updateFooterText = (key: "tagline" | "note", language: keyof LocalizedText, value: string) => {
    save.reset();
    setValidationError("");
    setRestoredNotice("");
    setBranding((current) => ({
      ...current,
      footer: {
        ...current.footer,
        [key]: { ...current.footer[key], [language]: value },
      },
    }));
  };
  const updateFooterFlag = (key: "showLogo" | "showShareButton", value: boolean) => {
    save.reset();
    setValidationError("");
    setRestoredNotice("");
    setBranding((current) => ({
      ...current,
      footer: { ...current.footer, [key]: value },
    }));
  };

  const handleRestoreDefaults = async () => {
    setRestoringDefaults(true);
    setValidationError("");
    save.reset();
    try {
      const defaults = await apiRequest<Partial<Branding>>("/dashboard/branding/defaults");
      setBranding(mergeBranding(defaults));
    } catch {
      setBranding(mergeBranding(defaultBranding));
    } finally {
      setRestoringDefaults(false);
      setConfirmResetOpen(false);
      setRestoredNotice("تم استرجاع البيانات الافتراضية في النموذج. راجع المعاينة ثم اضغط «حفظ التغييرات» لتطبيقها.");
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit || logoUploading) return;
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

  return <>
    <PageTitle
      eyebrow="مظهر علامتك"
      title="الهوية والتصميم"
      action={
        canEdit ? (
          <button
            type="button"
            className="secondary"
            disabled={restoringDefaults || save.isPending}
            onClick={() => setConfirmResetOpen(true)}
          >
            <RotateCcw aria-hidden="true" />
            استعادة البيانات الافتراضية
          </button>
        ) : undefined
      }
    />
    <div className="editor identity-editor">
      <form onSubmit={submit} noValidate>
        <fieldset disabled={!canEdit} className="identity-fieldset">
          <h3>بيانات النشاط</h3>
          <div className="two">
            <label>الاسم بالعربية<input value={branding.businessName.ar} onChange={(event) => updateText("businessName", "ar", event.target.value)} required /></label>
            <label>English name<input dir="ltr" value={branding.businessName.en} onChange={(event) => updateText("businessName", "en", event.target.value)} required /></label>
          </div>
          <div className="two">
            <label>الشعار التعريفي بالعربية<input value={branding.slogan.ar} onChange={(event) => updateText("slogan", "ar", event.target.value)} /></label>
            <label>English slogan<input dir="ltr" value={branding.slogan.en} onChange={(event) => updateText("slogan", "en", event.target.value)} /></label>
          </div>

          <h3>الشعار والألوان</h3>
          <ImageUploadField
            label="شعار النشاط"
            folder="branding"
            value={branding.logo}
            onChange={(url) => update("logo", url || "/logo.png")}
            onUploadingChange={setLogoUploading}
            allowRemove={false}
            previewShape="circle"
            hint="ارفع شعارًا بدقة عالية (PNG أو WebP أو JPG، بحد أقصى 8 ميجابايت)"
          />
          <div className="three color-fields">
            <label>اللون الرئيسي<input type="color" value={branding.primaryColor} onChange={(event) => update("primaryColor", event.target.value)} /><small>{branding.primaryColor}</small></label>
            <label>اللون المساعد<input type="color" value={branding.secondaryColor} onChange={(event) => update("secondaryColor", event.target.value)} /><small>{branding.secondaryColor}</small></label>
            <label>لون الخلفية<input type="color" value={branding.backgroundColor} onChange={(event) => update("backgroundColor", event.target.value)} /><small>{branding.backgroundColor}</small></label>
          </div>

          <h3>أسلوب العرض</h3>
          <label>شكل البطاقات<select value={branding.cardStyle} onChange={(event) => update("cardStyle", event.target.value as Branding["cardStyle"])}><option value="soft">ناعم</option><option value="rounded">دائري</option><option value="minimal">بسيط</option></select></label>
          <div className="two">
            <label>الخط العربي<select value={branding.arabicFont} onChange={(event) => update("arabicFont", event.target.value)}><option value="Cairo">Cairo</option><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option></select></label>
            <label>English font<select value={branding.englishFont} onChange={(event) => update("englishFont", event.target.value)}><option value="Inter">Inter</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option></select></label>
          </div>
          <label className="check-field identity-check"><input type="checkbox" checked={branding.showProductImages} onChange={(event) => update("showProductImages", event.target.checked)} /> عرض صور المنتجات</label>
          <label className="check-field identity-check">
            <input
              type="checkbox"
              checked={branding.showSmartBadges}
              onChange={(event) => update("showSmartBadges", event.target.checked)}
            />
            إظهار الشارات التلقائية للمنتجات (جديد · الأكثر طلبًا · الأكثر مشاهدة)
          </label>
          <small style={{ color: "#5f7470", marginTop: "-6px", display: "block", fontSize: "12px", lineHeight: 1.6 }}>
            تُحسب هذه الشارات تلقائيًا من الطلبات والمشاهدات الحقيقية وتاريخ الإضافة. يمكنك إلغاء تفعيلها لإخفائها ومنح جميع المنتجات فرصة بيع متساوية.
          </small>

          <h3>إعدادات تذييل الصفحة (Footer)</h3>
          <div className="identity-footer-note">
            <Info aria-hidden="true" />
            <span>لإدارة روابط التواصل الاجتماعي (فيسبوك، إنستجرام، تيك توك، واتساب) استخدم قسم «واتساب والتواصل».</span>
          </div>
          <div className="two">
            <label>
              النص التعريفي في التذييل (عربي)
              <input
                value={branding.footer.tagline.ar}
                onChange={(event) => updateFooterText("tagline", "ar", event.target.value)}
                maxLength={220}
                placeholder="حلويات ومخبوزات طازجة يومياً"
              />
            </label>
            <label>
              Footer tagline (English)
              <input
                dir="ltr"
                value={branding.footer.tagline.en}
                onChange={(event) => updateFooterText("tagline", "en", event.target.value)}
                maxLength={220}
                placeholder="Fresh sweets & pastries crafted daily"
              />
            </label>
          </div>
          <div className="two">
            <label>
              ملاحظة أو سطر إضافي (عربي)
              <input
                value={branding.footer.note.ar}
                onChange={(event) => updateFooterText("note", "ar", event.target.value)}
                maxLength={220}
                placeholder="مثال: الأسعار شاملة الضريبة · الطلبات يومياً"
              />
            </label>
            <label>
              Extra footer note (English)
              <input
                dir="ltr"
                value={branding.footer.note.en}
                onChange={(event) => updateFooterText("note", "en", event.target.value)}
                maxLength={220}
                placeholder="Optional note or copyright"
              />
            </label>
          </div>
          <div className="identity-footer-checks">
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.footer.showLogo}
                onChange={(event) => updateFooterFlag("showLogo", event.target.checked)}
              />
              عرض الشعار في التذييل
            </label>
            <label className="check-field identity-check">
              <input
                type="checkbox"
                checked={branding.footer.showShareButton}
                onChange={(event) => updateFooterFlag("showShareButton", event.target.checked)}
              />
              عرض زر المشاركة في التذييل
            </label>
          </div>
        </fieldset>

        {restoredNotice && (
          <div className="status-message info" role="status">
            <Info aria-hidden="true" /><span>{restoredNotice}</span>
          </div>
        )}
        {save.isSuccess && <div className="status-message success"><CheckCircle2 /> تم حفظ إعدادات الهوية بنجاح.</div>}
        {formError && <div className="status-message error" role="alert"><AlertCircle aria-hidden="true" /><span>{formError}</span></div>}

        {canEdit ? (
          <div className="identity-actions-row">
            <button className="primary identity-save" disabled={save.isPending || logoUploading}>
              {save.isPending ? "جاري الحفظ…" : logoUploading ? "بانتظار اكتمال رفع الشعار…" : "حفظ التغييرات"}
            </button>
          </div>
        ) : (
          <small className="settings-readonly-note">لديك صلاحية عرض فقط لهذا القسم ولا يمكنك حفظ تعديلات.</small>
        )}
      </form>

      <div className="preview">
        <span>معاينة حية</span>
        <div className={`identity-preview card-${branding.cardStyle}`} style={{ background: branding.backgroundColor, fontFamily: previewFont }}>
          <img src={branding.logo || "/logo.png"} alt="" />
          <h2 style={{ color: branding.primaryColor }}>{branding.businessName.ar || "اسم النشاط"}</h2>
          <p>{branding.slogan.ar || "الشعار التعريفي"}</p>
          <article>
            {branding.showProductImages && <div><Sparkles aria-hidden="true" /></div>}
            <b>بقلاوة مشكلة</b>
            <strong style={{ color: branding.primaryColor }}>85 ج.م</strong>
          </article>
          <div className="identity-footer-preview" style={{ background: branding.primaryColor }}>
            {branding.footer.showLogo && <img src={branding.logo || "/logo.png"} alt="" />}
            <div>
              <strong>{branding.businessName.ar || "اسم النشاط"}{branding.footer.tagline.ar ? ` · ${branding.footer.tagline.ar}` : ""}</strong>
              {branding.footer.note.ar && <small>{branding.footer.note.ar}</small>}
            </div>
          </div>
        </div>
      </div>
    </div>

    {confirmResetOpen && (
      <ConfirmDialog
        title="استعادة البيانات الافتراضية"
        message="سيتم استرجاع اسم النشاط والشعار والألوان والخطوط وإعدادات التذييل الافتراضية داخل النموذج للمراجعة، ولن تتغير البيانات المنشورة إلا بعد الضغط على «حفظ التغييرات»."
        confirmLabel="استرجاع الافتراضي"
        pendingLabel="جارٍ الاسترجاع…"
        pending={restoringDefaults}
        onConfirm={handleRestoreDefaults}
        onCancel={() => setConfirmResetOpen(false)}
      />
    )}
  </>;
}
