import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuCircleAlert as AlertCircle,
  LuClock as Clock,
  LuLoaderCircle as LoaderCircle,
  LuMoonStar as MoonStar,
  LuSparkles as Sparkles,
  LuTruck as Truck,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError, isConflictError } from "../api/errors";
import { canEditSection } from "../permissions";
import type { User } from "../types";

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

export type DeliveryFeeMode = "by_area" | "fixed" | "free";

export type DeliverySettings = {
  feeMode: DeliveryFeeMode;
  fixedFee: number;
  note: LocalizedMessage;
};

type WorkingHoursResponse = {
  workingHours?: WorkingHours;
  deliverySettings?: DeliverySettings;
  updatedAt?: string | null;
};

const defaultDeliverySettings: DeliverySettings = {
  feeMode: "by_area",
  fixedFee: 0,
  note: { ar: "", en: "" },
};

function mergeDeliverySettings(incoming?: Partial<DeliverySettings> | null): DeliverySettings {
  return {
    feeMode:
      incoming?.feeMode === "fixed" || incoming?.feeMode === "free"
        ? incoming.feeMode
        : defaultDeliverySettings.feeMode,
    fixedFee:
      typeof incoming?.fixedFee === "number" && Number.isFinite(incoming.fixedFee) && incoming.fixedFee >= 0
        ? incoming.fixedFee
        : 0,
    note: { ar: "", en: "", ...(incoming?.note ?? {}) },
  };
}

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

export function DeliveryTimingCard({ user }: { user?: User }) {
  const queryClient = useQueryClient();
  const canEdit = user
    ? canEditSection(user, "locations") || canEditSection(user, "ordering_settings")
    : true;

  const query = useQuery<WorkingHoursResponse>({
    queryKey: ["working-hours"],
    queryFn: () => apiRequest("/dashboard/working-hours"),
  });

  const [workingHours, setWorkingHours] = useState<WorkingHours>(() => mergeWorkingHours(query.data?.workingHours));
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>(() =>
    mergeDeliverySettings(query.data?.deliverySettings),
  );
  const [hoursError, setHoursError] = useState("");

  useEffect(() => {
    if (query.data?.workingHours) {
      setWorkingHours(mergeWorkingHours(query.data.workingHours));
    }
    if (query.data?.deliverySettings) {
      setDeliverySettings(mergeDeliverySettings(query.data.deliverySettings));
    }
  }, [query.data]);

  const saveWorkingHours = useMutation({
    mutationFn: (payload: { workingHours: WorkingHours; deliverySettings: DeliverySettings; expectedUpdatedAt?: string }) =>
      apiRequest<WorkingHoursResponse>("/dashboard/working-hours", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      const normalized = mergeWorkingHours(res.workingHours);
      const normalizedDelivery = mergeDeliverySettings(res.deliverySettings);
      setWorkingHours(normalized);
      setDeliverySettings(normalizedDelivery);
      queryClient.setQueryData(["working-hours"], {
        workingHours: normalized,
        deliverySettings: normalizedDelivery,
        updatedAt: res.updatedAt ?? null,
      });
      queryClient.invalidateQueries({ queryKey: ["ordering-settings"] });
      toast.success("تم حفظ مواعيد ورسوم التوصيل بنجاح");
    },
    onError: (err) => {
      if (isConflictError(err)) {
        queryClient.invalidateQueries({ queryKey: ["working-hours"] });
      }
      toast.error(friendlyError(err, "تعذر حفظ إعدادات التوصيل."));
    },
  });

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
        setHoursError("اختر يوم عمل واحدًا على الأقل عند تفعيل مواعيد التوصيل.");
        return;
      }
    }
    if (deliverySettings.feeMode === "fixed" && (!Number.isFinite(deliverySettings.fixedFee) || deliverySettings.fixedFee <= 0)) {
      setHoursError("يرجى إدخال قيمة رسوم التوصيل الثابتة (أكبر من صفر) أو اختيار توصيل مجاني.");
      return;
    }
    saveWorkingHours.mutate({
      workingHours: { ...workingHours, timezone: CAIRO_TIMEZONE },
      deliverySettings: {
        ...deliverySettings,
        fixedFee: deliverySettings.feeMode === "fixed" ? deliverySettings.fixedFee : 0,
      },
      ...(query.data?.updatedAt ? { expectedUpdatedAt: query.data.updatedAt } : {}),
    });
  };

  if (query.isError) {
    return (
      <div className="page-error delivery-timing-section">
        تعذر تحميل مواعيد التوصيل. <button type="button" onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    );
  }

  if (query.isLoading && !query.data) {
    return null;
  }

  const displayedHoursError =
    hoursError || (saveWorkingHours.isError ? friendlyError(saveWorkingHours.error, "تعذر حفظ مواعيد التوصيل.") : "");
  const openNow = isCurrentlyOpen(workingHours);
  const isOvernight =
    workingHours.openTime &&
    workingHours.closeTime &&
    toMinutes(workingHours.closeTime) < toMinutes(workingHours.openTime);

  return (
    <form
      className="ordering-settings-card settings-panel working-hours-panel delivery-timing-section"
      onSubmit={submitWorkingHours}
      noValidate
    >
      <div className="settings-card-head">
        <div className="audit-actor">
          <span className="audit-action-icon tone-amber" aria-hidden="true"><Clock /></span>
          <div>
            <h3>مواعيد التوصيل والطلب أونلاين</h3>
            <p>حدّد أوقات استقبال طلبات التوصيل عبر واتساب فقط بتوقيت القاهرة (لا تؤثر على مواعيد عمل الفروع الفعلية). خارج هذه المواعيد يتوقف الطلب أونلاين مع إظهار شارة عائمة للعميل.</p>
          </div>
        </div>
        <span className={`tag-pill ${!workingHours.enabled ? "tone-slate" : openNow ? "tone-emerald" : "tone-amber"}`}>
          {!workingHours.enabled ? "التوصيل متاح دائمًا" : openNow ? "التوصيل متاح الآن" : "التوصيل متوقف الآن"}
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
          <strong>تفعيل مواعيد التوصيل لطلبات واتساب فقط</strong>
          <small>عند التفعيل، يتوقف إرسال طلبات التوصيل عبر واتساب خارج ساعات التوصيل المحددة بينما تظل الفروع وفق مواعيدها المعتادة.</small>
        </div>
      </label>

      <div className={`wh-body-grid${workingHours.enabled ? "" : " muted"}`}>
        <div className="wh-col-schedule">
          <h4 className="wh-sub-heading">أوقات وأيام التوصيل</h4>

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
              <span>أيام التوصيل</span>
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
            <div className="wh-days-grid" role="group" aria-label="أيام التوصيل">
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
              <span>معاينة رسالة البانر خارج مواعيد التوصيل</span>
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
              خصّص الرسالة التي تظهر للعميل خارج مواعيد التوصيل، أو اترك أي حقل فارغًا لاستخدام الرسالة الافتراضية.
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

      <div className="wh-delivery-fee-section">
        <div className="wh-messages-head">
          <h4 className="wh-sub-heading" style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <Truck aria-hidden="true" style={{ width: 16, height: 16 }} />
            <span>رسوم وسياسة التوصيل</span>
          </h4>
          <small className="wh-messages-hint">
            تظهر بوضوح للعميل داخل السلة وفي رسالة طلب واتساب (وعند اختيار الاستلام من الفرع لا تُضاف أي رسوم).
          </small>
        </div>

        <div className="wh-days-grid" role="group" aria-label="نظام رسوم التوصيل" style={{ marginTop: 10 }}>
          {([
            { value: "by_area", label: "حسب المنطقة عبر واتساب" },
            { value: "fixed", label: "رسوم توصيل ثابتة" },
            { value: "free", label: "توصيل مجاني" },
          ] as const).map((mode) => {
            const active = deliverySettings.feeMode === mode.value;
            return (
              <button
                key={mode.value}
                type="button"
                className={`wh-day-btn${active ? " active" : ""}`}
                aria-pressed={active}
                disabled={!canEdit}
                onClick={() => {
                  setHoursError("");
                  setDeliverySettings((cur) => ({ ...cur, feeMode: mode.value }));
                }}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {deliverySettings.feeMode === "fixed" && (
          <div style={{ marginTop: 12, maxWidth: 260 }}>
            <label className="settings-field">
              <span>قيمة رسوم التوصيل (ج.م)</span>
              <input
                dir="ltr"
                type="number"
                min="1"
                max="10000"
                step="0.5"
                readOnly={!canEdit}
                disabled={!canEdit}
                value={deliverySettings.fixedFee || ""}
                placeholder="مثال: 25"
                onChange={(e) => {
                  setHoursError("");
                  setDeliverySettings((cur) => ({ ...cur, fixedFee: Math.max(0, Number(e.target.value) || 0) }));
                }}
              />
            </label>
          </div>
        )}

        {deliverySettings.feeMode === "by_area" && (
          <div className="wh-msg-grid" style={{ marginTop: 12 }}>
            <label className="settings-field">
              <span>توضيح رسوم التوصيل بالعربية (اختياري)</span>
              <input
                type="text"
                maxLength={200}
                readOnly={!canEdit}
                value={deliverySettings.note.ar}
                placeholder="تُحدَّد رسوم التوصيل حسب المنطقة عبر واتساب"
                onChange={(e) =>
                  setDeliverySettings((cur) => ({ ...cur, note: { ...cur.note, ar: e.target.value } }))
                }
              />
            </label>
            <label className="settings-field">
              <span>Delivery fee note in English (optional)</span>
              <input
                dir="ltr"
                type="text"
                maxLength={200}
                readOnly={!canEdit}
                value={deliverySettings.note.en}
                placeholder="Delivery fee is confirmed by area on WhatsApp"
                onChange={(e) =>
                  setDeliverySettings((cur) => ({ ...cur, note: { ...cur.note, en: e.target.value } }))
                }
              />
            </label>
          </div>
        )}
      </div>

      {displayedHoursError && (
        <div className="status-message error" role="alert">
          <AlertCircle aria-hidden="true" /><span>{displayedHoursError}</span>
        </div>
      )}

      <div className="wh-footer-actions">
        {canEdit ? (
          <button className="primary settings-submit wh-save-btn" disabled={saveWorkingHours.isPending}>
            {saveWorkingHours.isPending ? <><LoaderCircle className="spin-icon" aria-hidden="true" /> جارٍ الحفظ…</> : "حفظ إعدادات التوصيل"}
          </button>
        ) : (
          <small className="settings-readonly-note">لا تملك صلاحية تعديل إعدادات التوصيل.</small>
        )}
      </div>
    </form>
  );
}
