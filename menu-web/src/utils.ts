import type { Language, LocalizedText } from "./types";

export const localize = (value: LocalizedText | undefined, language: Language) =>
  value?.[language] || value?.ar || value?.en || "";

export const formatMoney = (amount: number, language: Language) =>
  new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
  }).format(amount);
