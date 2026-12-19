export type LocalizedMessage = {
  ar: string;
  en: string;
};

export type DeliveryFeeMode = "by_area" | "fixed" | "free";

export type DeliverySettings = {
  feeMode: DeliveryFeeMode;
  fixedFee: number;
  note: LocalizedMessage;
};

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = {
  feeMode: "by_area",
  fixedFee: 0,
  note: { ar: "", en: "" },
};

export type WorkingHoursConfig = {
  enabled: boolean;
  timezone: string;
  openTime: string;
  closeTime: string;
  days: number[];
  bannerTitle?: LocalizedMessage;
  bannerMessage?: LocalizedMessage;
  cartMessage?: LocalizedMessage;
};

export type WorkingHoursStatus = {
  isOpen: boolean;
  enabled: boolean;
  timezone: string;
  openTime: string;
  closeTime: string;
  days: number[];
  bannerTitle?: LocalizedMessage;
  bannerMessage?: LocalizedMessage;
  cartMessage?: LocalizedMessage;
  nextOpenDay: number | null;
  opensToday: boolean;
  opensTomorrow: boolean;
};

const EMPTY_LOCALIZED: LocalizedMessage = { ar: "", en: "" };

export const DEFAULT_WORKING_HOURS: WorkingHoursConfig = {
  enabled: false,
  timezone: "Africa/Cairo",
  openTime: "09:00",
  closeTime: "23:00",
  days: [0, 1, 2, 3, 4, 5, 6],
  bannerTitle: { ...EMPTY_LOCALIZED },
  bannerMessage: { ...EMPTY_LOCALIZED },
  cartMessage: { ...EMPTY_LOCALIZED },
};

function sanitizeLocalized(raw: unknown, maxLen: number): LocalizedMessage {
  if (!raw || typeof raw !== "object") return { ar: "", en: "" };
  const obj = raw as Record<string, unknown>;
  const clean = (v: unknown) =>
    typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, maxLen) : "";
  return { ar: clean(obj.ar), en: clean(obj.en) };
}

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const DAY_NAMES_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const DAY_NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function isValidTimezone(tz: string): boolean {
  if (!tz || typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function isValidTime24h(value: string): boolean {
  return typeof value === "string" && TIME_24H_REGEX.test(value);
}

export function timeToMinutes(value: string): number {
  const match = TIME_24H_REGEX.exec(value);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function normalizeWorkingHours(raw?: Record<string, unknown> | null): WorkingHoursConfig {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_WORKING_HOURS,
      days: [...DEFAULT_WORKING_HOURS.days],
      bannerTitle: { ...EMPTY_LOCALIZED },
      bannerMessage: { ...EMPTY_LOCALIZED },
      cartMessage: { ...EMPTY_LOCALIZED },
    };
  }

  const enabled = typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_WORKING_HOURS.enabled;
  const timezone =
    typeof raw.timezone === "string" && isValidTimezone(raw.timezone.trim())
      ? raw.timezone.trim()
      : DEFAULT_WORKING_HOURS.timezone;
  const openTime =
    typeof raw.openTime === "string" && isValidTime24h(raw.openTime.trim())
      ? raw.openTime.trim()
      : DEFAULT_WORKING_HOURS.openTime;
  const closeTime =
    typeof raw.closeTime === "string" && isValidTime24h(raw.closeTime.trim())
      ? raw.closeTime.trim()
      : DEFAULT_WORKING_HOURS.closeTime;

  let days: number[] = [...DEFAULT_WORKING_HOURS.days];
  if (Array.isArray(raw.days)) {
    const cleaned = Array.from(
      new Set(
        raw.days
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      ),
    ).sort((a, b) => a - b);
    days = cleaned;
  }

  return {
    enabled,
    timezone,
    openTime,
    closeTime,
    days,
    bannerTitle: sanitizeLocalized(raw.bannerTitle, 140),
    bannerMessage: sanitizeLocalized(raw.bannerMessage, 320),
    cartMessage: sanitizeLocalized(raw.cartMessage, 320),
  };
}

export function validateWorkingHoursInput(
  raw: Record<string, unknown>,
  fallback: WorkingHoursConfig = DEFAULT_WORKING_HOURS,
): { ok: true; value: WorkingHoursConfig } | { ok: false; message: string } {
  const enabled = typeof raw.enabled === "boolean" ? raw.enabled : fallback.enabled;

  const timezone =
    raw.timezone !== undefined
      ? typeof raw.timezone === "string"
        ? raw.timezone.trim()
        : ""
      : fallback.timezone;
  if (!isValidTimezone(timezone)) {
    return { ok: false, message: "Invalid timezone for working hours." };
  }

  const openTime =
    raw.openTime !== undefined
      ? typeof raw.openTime === "string"
        ? raw.openTime.trim()
        : ""
      : fallback.openTime;
  if (!isValidTime24h(openTime)) {
    return { ok: false, message: "Invalid opening time. Use HH:MM 24-hour format." };
  }

  const closeTime =
    raw.closeTime !== undefined
      ? typeof raw.closeTime === "string"
        ? raw.closeTime.trim()
        : ""
      : fallback.closeTime;
  if (!isValidTime24h(closeTime)) {
    return { ok: false, message: "Invalid closing time. Use HH:MM 24-hour format." };
  }

  let days = fallback.days;
  if (raw.days !== undefined) {
    if (!Array.isArray(raw.days)) {
      return { ok: false, message: "Working days must be an array of weekday numbers (0-6)." };
    }
    const invalid = raw.days.some((d) => typeof d !== "number" || !Number.isInteger(d) || d < 0 || d > 6);
    if (invalid) {
      return { ok: false, message: "Working days must contain weekday integers between 0 and 6." };
    }
    days = Array.from(new Set(raw.days)).sort((a, b) => a - b);
  }

  if (enabled) {
    if (openTime === closeTime) {
      return { ok: false, message: "Opening time and closing time must be different." };
    }
    if (days.length === 0) {
      return { ok: false, message: "Select at least one working day when working hours are enabled." };
    }
  }

  const bannerTitle =
    raw.bannerTitle !== undefined
      ? sanitizeLocalized(raw.bannerTitle, 140)
      : sanitizeLocalized(fallback.bannerTitle, 140);
  const bannerMessage =
    raw.bannerMessage !== undefined
      ? sanitizeLocalized(raw.bannerMessage, 320)
      : sanitizeLocalized(fallback.bannerMessage, 320);
  const cartMessage =
    raw.cartMessage !== undefined
      ? sanitizeLocalized(raw.cartMessage, 320)
      : sanitizeLocalized(fallback.cartMessage, 320);

  return {
    ok: true,
    value: { enabled, timezone, openTime, closeTime, days, bannerTitle, bannerMessage, cartMessage },
  };
}

export function normalizeDeliverySettings(raw?: Record<string, unknown> | null): DeliverySettings {
  if (!raw || typeof raw !== "object") {
    return {
      feeMode: DEFAULT_DELIVERY_SETTINGS.feeMode,
      fixedFee: DEFAULT_DELIVERY_SETTINGS.fixedFee,
      note: { ...DEFAULT_DELIVERY_SETTINGS.note },
    };
  }
  const feeMode: DeliveryFeeMode =
    raw.feeMode === "fixed" || raw.feeMode === "free" ? raw.feeMode : "by_area";
  const rawFee = Number(raw.fixedFee ?? 0);
  const fixedFee =
    feeMode === "fixed" && Number.isFinite(rawFee) && rawFee > 0
      ? Math.round((Math.min(rawFee, 10_000) + Number.EPSILON) * 100) / 100
      : 0;
  return {
    feeMode,
    fixedFee,
    note: sanitizeLocalized(raw.note, 200),
  };
}

export function validateDeliverySettingsInput(
  raw: Record<string, unknown>,
  fallback: DeliverySettings = DEFAULT_DELIVERY_SETTINGS,
): { ok: true; value: DeliverySettings } | { ok: false; message: string } {
  const feeMode: DeliveryFeeMode =
    raw.feeMode !== undefined
      ? raw.feeMode === "by_area" || raw.feeMode === "fixed" || raw.feeMode === "free"
        ? raw.feeMode
        : ("" as DeliveryFeeMode)
      : fallback.feeMode;

  if (feeMode !== "by_area" && feeMode !== "fixed" && feeMode !== "free") {
    return { ok: false, message: "Invalid delivery fee mode. Use by_area, fixed, or free." };
  }

  let fixedFee = fallback.fixedFee;
  if (raw.fixedFee !== undefined) {
    const num = Number(raw.fixedFee);
    if (!Number.isFinite(num) || num < 0 || num > 10_000) {
      return { ok: false, message: "Delivery fee must be a valid non-negative number." };
    }
    fixedFee = Math.round((num + Number.EPSILON) * 100) / 100;
  }

  if (feeMode === "fixed" && fixedFee <= 0) {
    return { ok: false, message: "Enter a fixed delivery fee greater than 0, or choose free delivery." };
  }

  const note =
    raw.note !== undefined
      ? sanitizeLocalized(raw.note, 200)
      : sanitizeLocalized(fallback.note, 200);

  return {
    ok: true,
    value: {
      feeMode,
      fixedFee: feeMode === "fixed" ? fixedFee : 0,
      note,
    },
  };
}

function getLocalClock(now: Date, timezone: string): { day: number; minutes: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return {
    day: WEEKDAY_MAP[weekday] ?? 0,
    minutes: hour * 60 + minute,
  };
}

export function evaluateWorkingHours(
  config: WorkingHoursConfig,
  now: Date = new Date(),
): WorkingHoursStatus {
  const normalized = normalizeWorkingHours(config);
  if (!normalized.enabled) {
    return {
      isOpen: true,
      ...normalized,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

  const openMin = timeToMinutes(normalized.openTime);
  const closeMin = timeToMinutes(normalized.closeTime);
  if (openMin === closeMin || normalized.days.length === 0) {
    return {
      isOpen: false,
      ...normalized,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

  const { day: today, minutes: nowMin } = getLocalClock(now, normalized.timezone);
  const yesterday = (today + 6) % 7;
  const openSet = new Set(normalized.days);

  let isOpen = false;
  if (openMin < closeMin) {
    isOpen = openSet.has(today) && nowMin >= openMin && nowMin < closeMin;
  } else {
    // Overnight schedule (e.g., 10:00 -> 02:00)
    isOpen =
      (openSet.has(today) && nowMin >= openMin) ||
      (openSet.has(yesterday) && nowMin < closeMin);
  }

  if (isOpen) {
    return {
      isOpen: true,
      ...normalized,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

  // Find next opening day
  let nextOpenDay: number | null = null;
  let opensToday = false;
  let opensTomorrow = false;

  if (openSet.has(today) && nowMin < openMin) {
    nextOpenDay = today;
    opensToday = true;
  } else {
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidate = (today + offset) % 7;
      if (openSet.has(candidate)) {
        nextOpenDay = candidate;
        opensTomorrow = offset === 1;
        break;
      }
    }
  }

  return {
    isOpen: false,
    ...normalized,
    nextOpenDay,
    opensToday,
    opensTomorrow,
  };
}

export function formatTime12h(hhmm: string, locale: "ar" | "en"): string {
  const match = TIME_24H_REGEX.exec(hhmm);
  if (!match) return hhmm;
  const h24 = Number(match[1]);
  const min = match[2];
  const isPm = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = locale === "ar" ? (isPm ? "م" : "ص") : isPm ? "PM" : "AM";
  return `${h12}:${min} ${suffix}`;
}

export function buildClosedOrderMessage(status: WorkingHoursStatus, locale: "ar" | "en"): string {
  const customCart = status.cartMessage?.[locale]?.trim();
  if (customCart) return customCart;

  const openFormatted = formatTime12h(status.openTime, locale);
  const closeFormatted = formatTime12h(status.closeTime, locale);

  if (locale === "ar") {
    const nextHint = status.opensToday
      ? `ويعود التوصيل اليوم الساعة ${openFormatted}`
      : status.opensTomorrow
        ? `ويعود التوصيل غدًا الساعة ${openFormatted}`
        : status.nextOpenDay !== null
          ? `ويعود التوصيل يوم ${DAY_NAMES_AR[status.nextOpenDay]} الساعة ${openFormatted}`
          : "";
    return `نعتذر بلطف! خدمة التوصيل والطلب أونلاين متوقفة مؤقتًا خارج مواعيد التوصيل (${openFormatted} – ${closeFormatted}) بينما تعمل الفروع وفق مواعيدها المعتادة. ${nextHint}، وسنسعد بتجهيز طلبك فور عودة التوصيل!`;
  }

  const nextHint = status.opensToday
    ? `Online delivery resumes today at ${openFormatted}`
    : status.opensTomorrow
      ? `Online delivery resumes tomorrow at ${openFormatted}`
      : status.nextOpenDay !== null
        ? `Online delivery resumes on ${DAY_NAMES_EN[status.nextOpenDay]} at ${openFormatted}`
        : "Online delivery resumes soon";
  return `Online delivery ordering is currently paused outside delivery hours (${openFormatted} – ${closeFormatted}); our branches remain open during regular store hours. ${nextHint}, and we'd love to prepare your order!`;
}
