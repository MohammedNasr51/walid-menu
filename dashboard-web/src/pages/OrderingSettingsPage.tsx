import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LuCircleAlert as AlertCircle,
  LuCircleCheck as CheckCircle2,
  LuClock as Clock,
  LuExternalLink as ExternalLink,
  LuMoonStar as MoonStar,
  LuShare2 as Share2,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { FaFacebookF, FaInstagram, FaTiktok, FaWhatsapp } from "react-icons/fa6";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { canEditSection } from "../permissions";
import type { User } from "../types";

type SocialLinks = {
  facebook: string;
  instagram: string;
  tiktok: string;
  whatsapp: string;
};

export type LocalizedMessage = {
  ar: string;
  en: string;
};

export type WorkingHours = {
  enabled: boolean;
  timezone: string;
  openTime: string;
  closeTime: string;
  days: number[];
  bannerTitle?: LocalizedMessage;
  bannerMessage?: LocalizedMessage;
  cartMessage?: LocalizedMessage;
};

type Settings = {
  orderingWhatsapp: string;
  socialLinks?: SocialLinks;
  workingHours?: WorkingHours;
};

const emptySocial: SocialLinks = { facebook: "", instagram: "", tiktok: "", whatsapp: "" };
const defaultWorkingHours: WorkingHours = {
  enabled: false,
  timezone: "Africa/Cairo",
  openTime: "09:00",
  closeTime: "23:00",
  days: [0, 1, 2, 3, 4, 5, 6],
  bannerTitle: { ar: "", en: "" },
  bannerMessage: { ar: "", en: "" },
  cartMessage: { ar: "", en: "" },
};

function mergeWorkingHours(incoming?: Partial<WorkingHours> | null): WorkingHours {
  return {
    ...defaultWorkingHours,
    ...(incoming ?? {}),
    bannerTitle: { ar: "", en: "", ...(incoming?.bannerTitle ?? {}) },
    bannerMessage: { ar: "", en: "", ...(incoming?.bannerMessage ?? {}) },
    cartMessage: { ar: "", en: "", ...(incoming?.cartMessage ?? {}) },
  };
}

const WEEKDAYS_AR: Array<{ value: number; label: string }> = [
  { value: 6, label: "السبت" },
  { value: 0, label: "الأحد" },
  { value: 1, label: "الإثنين" },
  { value: 2, label: "الثلاثاء" },
  { value: 3, label: "الأربعاء" },
  { value: 4, label: "الخميس" },
  { value: 5, label: "الجمعة" },
];

const CAIRO_TIMEZONE = "Africa/Cairo";

function formatArabicTime12h(hhmm: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return hhmm;
  const h24 = Number(match[1]);
  const min = match[2];
  const isPm = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${isPm ? "مساءً" : "صباحًا"}`;
}

function toMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

function isCurrentlyOpen(wh: WorkingHours): boolean {
  if (!wh.enabled) return true;
  if (!wh.days.length || wh.openTime === wh.closeTime) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: wh.timezone || "Africa/Cairo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const today = map[parts.find((p) => p.type === "weekday")?.value ?? "Sun"] ?? 0;
    const yesterday = (today + 6) % 7;
    const rawH = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const nowMin = (rawH === 24 ? 0 : rawH) * 60 + Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    const openMin = toMinutes(wh.openTime);
    const closeMin = toMinutes(wh.closeTime);
    const daySet = new Set(wh.days);
    if (openMin < closeMin) {
      return daySet.has(today) && nowMin >= openMin && nowMin < closeMin;
    }
    return (daySet.has(today) && nowMin >= openMin) || (daySet.has(yesterday) && nowMin < closeMin);
  } catch {
    return true;
  }
}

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
  const [workingHours, setWorkingHours] = useState<WorkingHours>(() => mergeWorkingHours(query.data?.workingHours));

  const saveWhatsapp = useMutation({
    mutationFn: (orderingWhatsapp: string) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({ orderingWhatsapp }),
      }),
    onSuccess: (settings) => {
      setNumber(settings.orderingWhatsapp);
      queryClient.setQueryData(["ordering-settings"], settings);
    },
  });

  const saveWorkingHours = useMutation({
    mutationFn: (nextHours: WorkingHours) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({ workingHours: nextHours }),
      }),
    onSuccess: (settings) => {
      setWorkingHours(mergeWorkingHours(settings.workingHours));
      queryClient.setQueryData(["ordering-settings"], settings);
    },
  });

  const saveSocial = useMutation({
    mutationFn: (socialLinks: SocialLinks) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({ socialLinks }),
      }),
    onSuccess: (settings) => {
      setSocial({ ...emptySocial, ...(settings.socialLinks ?? {}) });
      queryClient.setQueryData(["ordering-settings"], settings);
    },
  });

  const [whatsappError, setWhatsappError] = useState("");
  const [hoursError, setHoursError] = useState("");
  const [socialError, setSocialError] = useState("");

  useEffect(() => {
    if (query.data) {
      setNumber(query.data.orderingWhatsapp || "");
      setSocial({ ...emptySocial, ...(query.data.socialLinks ?? {}) });
      setWorkingHours(mergeWorkingHours(query.data.workingHours));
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

  const updateHoursMessage = (
    field: "bannerTitle" | "bannerMessage" | "cartMessage",
    lang: "ar" | "en",
    value: string,
  ) => {
    setHoursError("");
    setWorkingHours((cur) => ({
      ...cur,
      [field]: {
        ar: cur[field]?.ar ?? "",
        en: cur[field]?.en ?? "",
        [lang]: value,
      },
    }));
  };

  const toggleDay = (dayValue: number) => {
    if (!canEdit) return;
    setHoursError("");
    setWorkingHours((cur) => {
      const exists = cur.days.includes(dayValue);
      const nextDays = exists
        ? cur.days.filter((d) => d !== dayValue)
        : [...cur.days, dayValue].sort((a, b) => a - b);
      return { ...cur, days: nextDays };
    });
  };

  const submitWorkingHours = (event: FormEvent) => {
    event.preventDefault();
    setHoursError("");
    if (workingHours.enabled) {
      if (!workingHours.openTime || !workingHours.closeTime) {
        setHoursError("يرجى تحديد وقت الفتح ووقت الإغلاق.");
        return;
      }
      if (workingHours.openTime === workingHours.closeTime) {
        setHoursError("وقت الفتح يجب أن يختلف عن وقت الإغلاق.");
        return;
      }
      if (workingHours.days.length === 0) {
        setHoursError("اختر يوم عمل واحدًا على الأقل عند تفعيل مواعيد العمل.");
        return;
      }
    }
    saveWorkingHours.mutate({ ...workingHours, timezone: CAIRO_TIMEZONE });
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
  const displayedHoursError = hoursError || (saveWorkingHours.isError ? friendlyError(saveWorkingHours.error, "تعذر حفظ مواعيد العمل.") : "");
  const displayedSocialError = socialError || (saveSocial.isError ? friendlyError(saveSocial.error, "تعذر حفظ روابط التواصل.") : "");

  const cleanWaDigits = number.replace(/[^\d]/g, "");
  const waPreviewValid = cleanWaDigits.length >= 8 && cleanWaDigits.length <= 15 && !cleanWaDigits.startsWith("0");
  const openNow = isCurrentlyOpen(workingHours);
  const isOvernight = workingHours.openTime && workingHours.closeTime && toMinutes(workingHours.closeTime) < toMinutes(workingHours.openTime);

  return <>
    <PageTitle eyebrow="إعدادات الطلب والتواصل" title="واتساب ومواعيد العمل والتواصل" />
    {query.isLoading && <Skeleton />}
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

            {saveWhatsapp.isSuccess && !displayedWhatsappError && (
              <div className="status-message success"><CheckCircle2 aria-hidden="true" /><span>تم حفظ رقم واتساب بنجاح.</span></div>
            )}
            {displayedWhatsappError && (
              <div className="status-message error" role="alert">
                <AlertCircle aria-hidden="true" /><span>{displayedWhatsappError}</span>
              </div>
            )}

            {canEdit ? (
              <button className="primary settings-submit" disabled={saveWhatsapp.isPending}>
                {saveWhatsapp.isPending ? "جارٍ الحفظ..." : "حفظ رقم الطلبات"}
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

            {saveSocial.isSuccess && !displayedSocialError && (
              <div className="status-message success"><CheckCircle2 aria-hidden="true" /><span>تم حفظ روابط التواصل الاجتماعي بنجاح.</span></div>
            )}
            {displayedSocialError && (
              <div className="status-message error" role="alert">
                <AlertCircle aria-hidden="true" /><span>{displayedSocialError}</span>
              </div>
            )}

            {canEdit ? (
              <button className="primary settings-submit" disabled={saveSocial.isPending}>
                {saveSocial.isPending ? "جارٍ الحفظ..." : "حفظ روابط التواصل"}
              </button>
            ) : (
              <small className="settings-readonly-note">لا تملك صلاحية تعديل روابط التواصل.</small>
            )}
          </form>
        </div>

        <form className="ordering-settings-card settings-panel working-hours-panel" onSubmit={submitWorkingHours} noValidate>
          <div className="settings-card-head">
            <div className="audit-actor">
              <span className="audit-action-icon tone-amber" aria-hidden="true"><Clock /></span>
              <div>
                <h3>مواعيد عمل الكافيه والطلبات</h3>
                <p>حدّد أوقات استقبال طلبات التوصيل عبر واتساب بتوقيت القاهرة. خارج هذه المواعيد يتوقف الطلب تلقائيًا مع إظهار رسالة لطيفة للعميل.</p>
              </div>
            </div>
            <span className={`tag-pill ${!workingHours.enabled ? "tone-slate" : openNow ? "tone-emerald" : "tone-amber"}`}>
              {!workingHours.enabled ? "مفتوح دائمًا" : openNow ? "مفتوح الآن" : "مغلق الآن"}
            </span>
          </div>

          <label className="wh-toggle-row">
            <input
              type="checkbox"
              checked={workingHours.enabled}
              disabled={!canEdit}
              onChange={(e) => {
                setHoursError("");
                setWorkingHours((cur) => ({ ...cur, enabled: e.target.checked }));
              }}
            />
            <div>
              <strong>تفعيل مواعيد العمل لطلبات واتساب</strong>
              <small>عند التفعيل، لن يتمكن العملاء من إرسال طلبات واتساب خارج ساعات العمل المحددة.</small>
            </div>
          </label>

          <div className={`wh-body-grid${workingHours.enabled ? "" : " muted"}`}>
            <div className="wh-col-schedule">
              <h4 className="wh-sub-heading">أوقات وأيام العمل</h4>

              <div className="wh-time-grid">
                <label className="settings-field">
                  <span>وقت الفتح</span>
                  <input
                    dir="ltr"
                    type="time"
                    value={workingHours.openTime}
                    readOnly={!canEdit}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setHoursError("");
                      setWorkingHours((cur) => ({ ...cur, openTime: e.target.value }));
                    }}
                  />
                </label>
                <label className="settings-field">
                  <span>وقت الإغلاق</span>
                  <input
                    dir="ltr"
                    type="time"
                    value={workingHours.closeTime}
                    readOnly={!canEdit}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setHoursError("");
                      setWorkingHours((cur) => ({ ...cur, closeTime: e.target.value }));
                    }}
                  />
                </label>
              </div>

              <div className="wh-summary-strip">
                <span>
                  من <strong>{formatArabicTime12h(workingHours.openTime)}</strong> حتى <strong>{formatArabicTime12h(workingHours.closeTime)}</strong> (بتوقيت القاهرة)
                </span>
                {isOvernight && (
                  <span className="wh-overnight-badge">
                    <MoonStar aria-hidden="true" /> يمتد لما بعد منتصف الليل
                  </span>
                )}
              </div>

              <div className="wh-days-section">
                <div className="wh-days-head">
                  <span>أيام العمل</span>
                  {canEdit && (
                    <button
                      type="button"
                      className="wh-select-all-btn"
                      onClick={() => {
                        setHoursError("");
                        setWorkingHours((cur) => ({
                          ...cur,
                          days: cur.days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6],
                        }));
                      }}
                    >
                      {workingHours.days.length === 7 ? "إلغاء الكل" : "تحديد كل الأيام"}
                    </button>
                  )}
                </div>
                <div className="wh-days-grid" role="group" aria-label="أيام العمل">
                  {WEEKDAYS_AR.map((day) => {
                    const active = workingHours.days.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        className={`wh-day-btn${active ? " active" : ""}`}
                        aria-pressed={active}
                        disabled={!canEdit}
                        onClick={() => toggleDay(day.value)}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="wh-customer-preview">
                <div className="wh-preview-title">
                  <Sparkles aria-hidden="true" />
                  <span>معاينة رسالة البانر خارج مواعيد العمل</span>
                </div>
                <strong>
                  {workingHours.bannerTitle?.ar?.trim() || "أهلًا بك! فريقنا وخدمة التوصيل في استراحة قصيرة الآن"}
                </strong>
                <p>
                  {workingHours.bannerMessage?.ar?.trim() ||
                    `تقدر تتصفح المنيو وتجهّز سلتك بكل اللي بتحبه دلوقتي، وهنكون متحمسين جدًا نستقبل طلبك عبر واتساب فور فتح أبوابنا! (${formatArabicTime12h(workingHours.openTime)} – ${formatArabicTime12h(workingHours.closeTime)})`}
                </p>
              </div>
            </div>

            <div className="wh-col-messages">
              <div className="wh-messages-head">
                <h4 className="wh-sub-heading">رسائل الإغلاق في المنيو والسلة (اختياري)</h4>
                <small className="wh-messages-hint">
                  خصّص الرسالة التي تظهر للعميل خارج مواعيد العمل، أو اترك أي حقل فارغًا لاستخدام الرسالة الافتراضية.
                </small>
              </div>

              <div className="wh-msg-group">
                <span className="wh-msg-group-title">1. عنوان بانر المنيو</span>
                <div className="wh-msg-grid">
                  <label className="settings-field">
                    <span>بالعربية</span>
                    <input
                      type="text"
                      maxLength={140}
                      readOnly={!canEdit}
                      value={workingHours.bannerTitle?.ar ?? ""}
                      onChange={(e) => updateHoursMessage("bannerTitle", "ar", e.target.value)}
                      placeholder="أهلًا بك! فريقنا وخدمة التوصيل في استراحة قصيرة الآن"
                    />
                  </label>
                  <label className="settings-field">
                    <span>English</span>
                    <input
                      dir="ltr"
                      type="text"
                      maxLength={140}
                      readOnly={!canEdit}
                      value={workingHours.bannerTitle?.en ?? ""}
                      onChange={(e) => updateHoursMessage("bannerTitle", "en", e.target.value)}
                      placeholder="Welcome! Our team & delivery service are taking a quick breather"
                    />
                  </label>
                </div>
              </div>

              <div className="wh-msg-group">
                <span className="wh-msg-group-title">2. نص بانر المنيو</span>
                <div className="wh-msg-grid">
                  <label className="settings-field">
                    <span>بالعربية</span>
                    <textarea
                      rows={2}
                      maxLength={320}
                      readOnly={!canEdit}
                      value={workingHours.bannerMessage?.ar ?? ""}
                      onChange={(e) => updateHoursMessage("bannerMessage", "ar", e.target.value)}
                      placeholder="تقدر تتصفح المنيو وتجهّز سلتك بكل اللي بتحبه دلوقتي، وهنكون متحمسين جدًا نستقبل طلبك عبر واتساب فور فتح أبوابنا!"
                    />
                  </label>
                  <label className="settings-field">
                    <span>English</span>
                    <textarea
                      dir="ltr"
                      rows={2}
                      maxLength={320}
                      readOnly={!canEdit}
                      value={workingHours.bannerMessage?.en ?? ""}
                      onChange={(e) => updateHoursMessage("bannerMessage", "en", e.target.value)}
                      placeholder="Feel free to browse the menu and fill your cart — we can't wait to receive your order once we're back open!"
                    />
                  </label>
                </div>
              </div>

              <div className="wh-msg-group">
                <span className="wh-msg-group-title">3. رسالة السلة عند الإغلاق</span>
                <div className="wh-msg-grid">
                  <label className="settings-field">
                    <span>بالعربية</span>
                    <textarea
                      rows={2}
                      maxLength={320}
                      readOnly={!canEdit}
                      value={workingHours.cartMessage?.ar ?? ""}
                      onChange={(e) => updateHoursMessage("cartMessage", "ar", e.target.value)}
                      placeholder="الطلب عبر واتساب متوقف مؤقتًا خارج مواعيد العمل لأن فريق التوصيل في استراحة. احتفظ بسلتك وهنكون في قمة الحماس نجهز طلبك أول ما نفتح!"
                    />
                  </label>
                  <label className="settings-field">
                    <span>English</span>
                    <textarea
                      dir="ltr"
                      rows={2}
                      maxLength={320}
                      readOnly={!canEdit}
                      value={workingHours.cartMessage?.en ?? ""}
                      onChange={(e) => updateHoursMessage("cartMessage", "en", e.target.value)}
                      placeholder="WhatsApp delivery ordering is paused outside working hours. Keep your cart ready and we'll be thrilled to prepare it once we open!"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {saveWorkingHours.isSuccess && !displayedHoursError && (
            <div className="status-message success"><CheckCircle2 aria-hidden="true" /><span>تم حفظ مواعيد العمل والرسائل بنجاح.</span></div>
          )}
          {displayedHoursError && (
            <div className="status-message error" role="alert">
              <AlertCircle aria-hidden="true" /><span>{displayedHoursError}</span>
            </div>
          )}

          <div className="wh-footer-actions">
            {canEdit ? (
              <button className="primary settings-submit wh-save-btn" disabled={saveWorkingHours.isPending}>
                {saveWorkingHours.isPending ? "جارٍ الحفظ..." : "حفظ مواعيد العمل"}
              </button>
            ) : (
              <small className="settings-readonly-note">لا تملك صلاحية تعديل مواعيد العمل.</small>
            )}
          </div>
        </form>
      </div>
    )}
  </>;
}
