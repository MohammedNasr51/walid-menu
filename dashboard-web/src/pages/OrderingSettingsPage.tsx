import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCircleAlert as AlertCircle,
  LuExternalLink as ExternalLink,
  LuLoaderCircle as LoaderCircle,
  LuShare2 as Share2,
} from "react-icons/lu";
import { FaFacebookF, FaInstagram, FaTiktok, FaWhatsapp } from "react-icons/fa6";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import type { LocalizedMessage, WorkingHours } from "../components/DeliveryTimingCard";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { User } from "../types";

export type { LocalizedMessage, WorkingHours };

type SocialLinks = {
  facebook: string;
  instagram: string;
  tiktok: string;
  whatsapp: string;
};

type Settings = {
  orderingWhatsapp: string;
  socialLinks?: SocialLinks;
  workingHours?: WorkingHours;
  updatedAt?: string | null;
};

const emptySocial: SocialLinks = { facebook: "", instagram: "", tiktok: "", whatsapp: "" };

export function OrderingSettingsPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const canEdit = canEditSection(user, "ordering_settings");

  const query = useQuery<Settings>({
    queryKey: ["ordering-settings"],
    queryFn: () => apiRequest("/dashboard/ordering-settings"),
  });

  const [number, setNumber] = useState(() => query.data?.orderingWhatsapp || "");
  const [social, setSocial] = useState<SocialLinks>(() => ({
    ...emptySocial,
    ...(query.data?.socialLinks ?? {}),
  }));

  const saveWhatsapp = useMutation({
    mutationFn: (orderingWhatsapp: string) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({
          orderingWhatsapp,
          ...(query.data?.updatedAt ? { expectedUpdatedAt: query.data.updatedAt } : {}),
        }),
      }),
    onSuccess: (settings) => {
      setNumber(settings.orderingWhatsapp);
      queryClient.setQueryData(["ordering-settings"], settings);
      toast.success("تم حفظ رقم واتساب الطلبات بنجاح");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: ["ordering-settings"] });
      }
      toast.error(friendlyError(err, "تعذر حفظ رقم واتساب الطلبات."));
    },
  });

  const saveSocial = useMutation({
    mutationFn: (socialLinks: SocialLinks) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({
          socialLinks,
          ...(query.data?.updatedAt ? { expectedUpdatedAt: query.data.updatedAt } : {}),
        }),
      }),
    onSuccess: (settings) => {
      setSocial({ ...emptySocial, ...(settings.socialLinks ?? {}) });
      queryClient.setQueryData(["ordering-settings"], settings);
      toast.success("تم حفظ روابط التواصل الاجتماعي بنجاح");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: ["ordering-settings"] });
      }
      toast.error(friendlyError(err, "تعذر حفظ روابط التواصل الاجتماعي."));
    },
  });

  const [whatsappError, setWhatsappError] = useState("");
  const [socialError, setSocialError] = useState("");

  useEffect(() => {
    if (query.data) {
      setNumber(query.data.orderingWhatsapp || "");
      setSocial({ ...emptySocial, ...(query.data.socialLinks ?? {}) });
    }
  }, [query.data]);

  const submitWhatsapp = (event: FormEvent) => {
    event.preventDefault();
    setWhatsappError("");
    const digits = number.replace(/[^\d]/g, "");
    if (!digits) {
      setWhatsappError("يرجى إدخال رقم واتساب الخاص بالطلبات.");
      return;
    }
    if (digits.startsWith("0") || digits.length < 8 || digits.length > 15) {
      setWhatsappError("رقم واتساب غير صحيح. أدخل الرقم بالصيغة الدولية بدون صفر في البداية (من 8 إلى 15 رقمًا، مثل: 201234567890).");
      return;
    }
    saveWhatsapp.mutate(number);
  };

  const submitSocial = (event: FormEvent) => {
    event.preventDefault();
    setSocialError("");
    const urlChecks: Array<[keyof Omit<SocialLinks, "whatsapp">, string]> = [
      ["facebook", "فيسبوك"],
      ["instagram", "إنستجرام"],
      ["tiktok", "تيك توك"],
    ];
    for (const [key, label] of urlChecks) {
      const value = social[key].trim();
      if (value && !/^https?:\/\/.+/i.test(value)) {
        setSocialError(`رابط ${label} غير صحيح. يجب أن يبدأ بـ https:// أو اتركه فارغًا لإخفائه.`);
        return;
      }
    }
    const waValue = social.whatsapp.trim();
    if (waValue && !/^https?:\/\/.+/i.test(waValue)) {
      const digits = waValue.replace(/[^\d]/g, "");
      if (digits.startsWith("0") || digits.length < 8 || digits.length > 15) {
        setSocialError("حقل واتساب للتواصل غير صحيح. أدخل رابط https://wa.me/... أو الرقم بالصيغة الدولية بدون صفر في البداية.");
        return;
      }
    }
    saveSocial.mutate(social);
  };

  const displayedWhatsappError = whatsappError || (saveWhatsapp.isError ? friendlyError(saveWhatsapp.error, "تعذر حفظ رقم واتساب.") : "");
  const displayedSocialError = socialError || (saveSocial.isError ? friendlyError(saveSocial.error, "تعذر حفظ روابط التواصل.") : "");

  const cleanWaDigits = number.replace(/[^\d]/g, "");
  const waPreviewValid = cleanWaDigits.length >= 8 && cleanWaDigits.length <= 15 && !cleanWaDigits.startsWith("0");

  return <>
    <PageTitle eyebrow="إعدادات الطلب والتواصل" title="واتساب والسوشيال" />
    {query.isLoading && <Skeleton variant="settings" />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل الإعدادات. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <div className="settings-page-layout">
        <div className="settings-stack">
          <form className="ordering-settings-card settings-panel" onSubmit={submitWhatsapp} noValidate>
            <div className="settings-card-head">
              <div className="audit-actor">
                <span className="audit-action-icon tone-emerald" aria-hidden="true"><FaWhatsapp /></span>
                <div>
                  <h3>رقم واتساب الطلبات</h3>
                  <p>يُحفظ الطلب في لوحة التحكم أولًا ثم تُفتح رسالة واتساب لهذا الرقم.</p>
                </div>
              </div>
              <span className={`tag-pill ${waPreviewValid ? "tone-emerald" : "tone-amber"}`}>
                {waPreviewValid ? "مُفعّل" : "غير مكتمل"}
              </span>
            </div>

            <label className="settings-field">
              <span>الرقم بالصيغة الدولية</span>
              <input
                dir="ltr"
                type="tel"
                inputMode="tel"
                value={number}
                onChange={(event) => { setWhatsappError(""); setNumber(event.target.value); }}
                placeholder="201234567890"
                readOnly={!canEdit}
                required
              />
              <small>أدخل رمز الدولة متبوعًا بالرقم بدون صفر في البداية (مثال: 201234567890).</small>
            </label>

            {waPreviewValid && (
              <div className="wa-preview-line">
                <span dir="ltr">wa.me/{cleanWaDigits}</span>
                <a href={`https://wa.me/${cleanWaDigits}`} target="_blank" rel="noreferrer">
                  تجربة الرابط <ExternalLink aria-hidden="true" />
                </a>
              </div>
            )}

            {displayedWhatsappError && (
              <div className="status-message error" role="alert">
                <AlertCircle aria-hidden="true" /><span>{displayedWhatsappError}</span>
              </div>
            )}

            {canEdit ? (
              <button className="primary settings-submit" disabled={saveWhatsapp.isPending}>
                {saveWhatsapp.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : "حفظ رقم الطلبات"}
              </button>
            ) : (
              <small className="settings-readonly-note">لا تملك صلاحية تعديل رقم الطلبات.</small>
            )}
          </form>

          <form className="ordering-settings-card settings-panel" onSubmit={submitSocial} noValidate>
            <div className="settings-card-head">
              <div className="audit-actor">
                <span className="audit-action-icon tone-indigo" aria-hidden="true"><Share2 /></span>
                <div>
                  <h3>روابط التواصل الاجتماعي</h3>
                  <p>تظهر الروابط المضافة كأيقونات في تذييل المنيو العام. اترك أي حقل فارغًا لإخفائه.</p>
                </div>
              </div>
            </div>

            <div className="social-fields-grid">
              <label className="social-field-label">
                <div className="social-label-row">
                  <span className="social-brand-title">
                    <i className="social-icon-dot tone-sky"><FaFacebookF aria-hidden="true" /></i>
                    فيسبوك (Facebook)
                  </span>
                  <small className={social.facebook.trim() ? "social-state-on" : "social-state-off"}>
                    {social.facebook.trim() ? "ظاهر" : "مخفي"}
                  </small>
                </div>
                <input
                  dir="ltr"
                  type="url"
                  value={social.facebook}
                  onChange={(e) => { setSocialError(""); setSocial((cur) => ({ ...cur, facebook: e.target.value })); }}
                  readOnly={!canEdit}
                  placeholder="https://www.facebook.com/yourpage"
                />
              </label>

              <label className="social-field-label">
                <div className="social-label-row">
                  <span className="social-brand-title">
                    <i className="social-icon-dot tone-rose"><FaInstagram aria-hidden="true" /></i>
                    إنستجرام (Instagram)
                  </span>
                  <small className={social.instagram.trim() ? "social-state-on" : "social-state-off"}>
                    {social.instagram.trim() ? "ظاهر" : "مخفي"}
                  </small>
                </div>
                <input
                  dir="ltr"
                  type="url"
                  value={social.instagram}
                  onChange={(e) => { setSocialError(""); setSocial((cur) => ({ ...cur, instagram: e.target.value })); }}
                  readOnly={!canEdit}
                  placeholder="https://www.instagram.com/yourpage"
                />
              </label>

              <label className="social-field-label">
                <div className="social-label-row">
                  <span className="social-brand-title">
                    <i className="social-icon-dot tone-slate"><FaTiktok aria-hidden="true" /></i>
                    تيك توك (TikTok)
                  </span>
                  <small className={social.tiktok.trim() ? "social-state-on" : "social-state-off"}>
                    {social.tiktok.trim() ? "ظاهر" : "مخفي"}
                  </small>
                </div>
                <input
                  dir="ltr"
                  type="url"
                  value={social.tiktok}
                  onChange={(e) => { setSocialError(""); setSocial((cur) => ({ ...cur, tiktok: e.target.value })); }}
                  readOnly={!canEdit}
                  placeholder="https://www.tiktok.com/@yourpage"
                />
              </label>

              <label className="social-field-label">
                <div className="social-label-row">
                  <span className="social-brand-title">
                    <i className="social-icon-dot tone-emerald"><FaWhatsapp aria-hidden="true" /></i>
                    واتساب للتواصل في التذييل
                  </span>
                  <small className={social.whatsapp.trim() ? "social-state-on" : "social-state-off"}>
                    {social.whatsapp.trim() ? "ظاهر" : "مخفي"}
                  </small>
                </div>
                <input
                  dir="ltr"
                  type="text"
                  value={social.whatsapp}
                  onChange={(e) => { setSocialError(""); setSocial((cur) => ({ ...cur, whatsapp: e.target.value })); }}
                  readOnly={!canEdit}
                  placeholder="https://wa.me/201234567890 أو 201234567890"
                />
              </label>
            </div>

            {displayedSocialError && (
              <div className="status-message error" role="alert">
                <AlertCircle aria-hidden="true" /><span>{displayedSocialError}</span>
              </div>
            )}

            {canEdit ? (
              <button className="primary settings-submit" disabled={saveSocial.isPending}>
                {saveSocial.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : "حفظ روابط التواصل"}
              </button>
            ) : (
              <small className="settings-readonly-note">لا تملك صلاحية تعديل روابط التواصل.</small>
            )}
          </form>
        </div>
      </div>
    )}
  </>;
}
