import type { Language, LocalizedText, WorkingHoursConfig } from "./types";

export type WorkingHoursStatus = {
  isOpen: boolean;
  enabled: boolean;
  openTime: string;
  closeTime: string;
  timezone: string;
  days: number[];
  bannerTitle?: LocalizedText;
  bannerMessage?: LocalizedText;
  cartMessage?: LocalizedText;
  nextOpenDay: number | null;
  opensToday: boolean;
  opensTomorrow: boolean;
};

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

function timeToMinutes(hhmm: string): number {
  const match = TIME_24H_REGEX.exec(hhmm);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getLocalClock(now: Date, timezone: string): { day: number; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "Africa/Cairo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    return {
      day: WEEKDAY_MAP[weekday] ?? 0,
      minutes: hour * 60 + minute,
    };
  } catch {
    return {
      day: now.getDay(),
      minutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

export function evaluateWorkingHours(
  config?: WorkingHoursConfig | null,
  now: Date = new Date(),
): WorkingHoursStatus {
  if (!config || !config.enabled) {
    return {
      isOpen: true,
      enabled: false,
      openTime: config?.openTime || "09:00",
      closeTime: config?.closeTime || "23:00",
      timezone: config?.timezone || "Africa/Cairo",
      days: config?.days ?? [0, 1, 2, 3, 4, 5, 6],
      bannerTitle: config?.bannerTitle,
      bannerMessage: config?.bannerMessage,
      cartMessage: config?.cartMessage,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

  const openTime = TIME_24H_REGEX.test(config.openTime) ? config.openTime : "09:00";
  const closeTime = TIME_24H_REGEX.test(config.closeTime) ? config.closeTime : "23:00";
  const days = Array.isArray(config.days) ? config.days : [0, 1, 2, 3, 4, 5, 6];
  const timezone = config.timezone || "Africa/Cairo";
  const openMin = timeToMinutes(openTime);
  const closeMin = timeToMinutes(closeTime);

  if (openMin === closeMin || days.length === 0) {
    return {
      isOpen: false,
      enabled: true,
      openTime,
      closeTime,
      timezone,
      days,
      bannerTitle: config.bannerTitle,
      bannerMessage: config.bannerMessage,
      cartMessage: config.cartMessage,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

  const { day: today, minutes: nowMin } = getLocalClock(now, timezone);
  const yesterday = (today + 6) % 7;
  const openSet = new Set(days);

  const isOpen =
    openMin < closeMin
      ? openSet.has(today) && nowMin >= openMin && nowMin < closeMin
      : (openSet.has(today) && nowMin >= openMin) || (openSet.has(yesterday) && nowMin < closeMin);

  if (isOpen) {
    return {
      isOpen: true,
      enabled: true,
      openTime,
      closeTime,
      timezone,
      days,
      bannerTitle: config.bannerTitle,
      bannerMessage: config.bannerMessage,
      cartMessage: config.cartMessage,
      nextOpenDay: null,
      opensToday: false,
      opensTomorrow: false,
    };
  }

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
    enabled: true,
    openTime,
    closeTime,
    timezone,
    days,
    bannerTitle: config.bannerTitle,
    bannerMessage: config.bannerMessage,
    cartMessage: config.cartMessage,
    nextOpenDay,
    opensToday,
    opensTomorrow,
  };
}

export function formatTime12h(hhmm: string, language: Language): string {
  const match = TIME_24H_REGEX.exec(hhmm);
  if (!match) return hhmm;
  const h24 = Number(match[1]);
  const min = match[2];
  const isPm = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = language === "ar" ? (isPm ? "م" : "ص") : isPm ? "PM" : "AM";
  return `${h12}:${min} ${suffix}`;
}

export function getClosedCopy(status: WorkingHoursStatus, language: Language) {
  const openStr = formatTime12h(status.openTime, language);
  const closeStr = formatTime12h(status.closeTime, language);
  const pickCustom = (field?: LocalizedText): string => {
    if (!field) return "";
    return (field[language] || "").trim();
  };

  const customBannerTitle = pickCustom(status.bannerTitle);
  const customBannerMessage = pickCustom(status.bannerMessage);
  const customCartMessage = pickCustom(status.cartMessage);

  if (language === "ar") {
    const nextOpenLabel = status.opensToday
      ? `اليوم الساعة ${openStr}`
      : status.opensTomorrow
        ? `غدًا الساعة ${openStr}`
        : status.nextOpenDay !== null
          ? `يوم ${DAY_NAMES_AR[status.nextOpenDay]} الساعة ${openStr}`
          : openStr;

    return {
      badge: "مواعيد التوصيل والطلب أونلاين",
      headline: customBannerTitle || "خدمة التوصيل والطلب أونلاين متوقفة مؤقتًا الآن",
      body:
        customBannerMessage ||
        "الفروع تعمل وفق مواعيدها المعتادة، ويمكنك تصفح المنيو وتجهيز سلتك الآن وسنسعد باستقبال طلب التوصيل عبر واتساب فور بدء مواعيد التوصيل!",
      cartHeadline: "سلتك جاهزة فور عودة التوصيل!",
      cartBody:
        customCartMessage ||
        "الطلب أونلاين والتوصيل متوقف مؤقتًا خارج مواعيد التوصيل. احتفظ بسلتك وسنجهز طلبك فور عودة الخدمة!",
      hoursLabel: `مواعيد التوصيل: ${openStr} – ${closeStr}`,
      nextOpenText: `يعود التوصيل: ${nextOpenLabel}`,
      ctaLabel: "يعود التوصيل قريبًا",
    };
  }

  const nextOpenLabel = status.opensToday
    ? `Today at ${openStr}`
    : status.opensTomorrow
      ? `Tomorrow at ${openStr}`
      : status.nextOpenDay !== null
        ? `${DAY_NAMES_EN[status.nextOpenDay]} at ${openStr}`
        : openStr;

  return {
    badge: "Online Delivery Hours",
    headline: customBannerTitle || "Online delivery ordering is currently paused",
    body:
      customBannerMessage ||
      "Our branches follow their regular in-store hours. Feel free to browse the menu and prepare your cart — we'll be happy to receive your WhatsApp delivery order as soon as delivery resumes!",
    cartHeadline: "Your cart is saved for when delivery resumes!",
    cartBody:
      customCartMessage ||
      "WhatsApp delivery ordering is paused outside delivery hours. Keep your cart ready and we'll prepare your order once delivery opens!",
    hoursLabel: `Delivery hours: ${openStr} – ${closeStr}`,
    nextOpenText: `Delivery resumes: ${nextOpenLabel}`,
    ctaLabel: "Delivery opens soon",
  };
}

export function getOpenCopy(status: WorkingHoursStatus, language: Language) {
  const openStr = formatTime12h(status.openTime, language);
  const closeStr = formatTime12h(status.closeTime, language);
  const dayNames = language === "ar" ? DAY_NAMES_AR : DAY_NAMES_EN;
  const activeDaysText =
    status.days.length === 7
      ? (language === "ar" ? "يوميًا" : "Daily")
      : status.days.map((d) => dayNames[d]).filter(Boolean).join(language === "ar" ? "، " : ", ");

  if (language === "ar") {
    return {
      pillLabel: `التوصيل متاح الآن · حتى ${closeStr}`,
      badge: "التوصيل والطلب أونلاين متاح الآن",
      headline: "نستقبل طلبات التوصيل عبر واتساب الآن!",
      body: "الفروع تعمل وفق مواعيدها المعتادة، وخدمة التوصيل والطلب أونلاين متاحة حاليًا حتى موعد انتهاء التوصيل.",
      hoursLabel: `مواعيد التوصيل: ${openStr} – ${closeStr}`,
      daysLabel: `أيام التوصيل: ${activeDaysText}`,
    };
  }

  return {
    pillLabel: `Delivery open now · until ${closeStr}`,
    badge: "Online delivery available now",
    headline: "We're currently accepting WhatsApp delivery orders!",
    body: "Our branches follow their regular in-store hours, and online delivery ordering is currently open.",
    hoursLabel: `Delivery hours: ${openStr} – ${closeStr}`,
    daysLabel: `Delivery days: ${activeDaysText}`,
  };
}
