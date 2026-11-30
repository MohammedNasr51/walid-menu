import type { Language, LocalizedText } from "./types";

export const DEFAULT_TENANT_SLUG = "waleed-eltantawy";

export function getTenantSlug(pathname?: string): string {
  const rawPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
  const firstSegment = rawPath.split("/").map((part) => part.trim()).filter(Boolean)[0] || "";
  return /^[a-z0-9-]+$/i.test(firstSegment) ? firstSegment.toLowerCase() : DEFAULT_TENANT_SLUG;
}

export const localize = (value: LocalizedText | undefined, language: Language) =>
  value?.[language] || value?.ar || value?.en || "";

export const formatMoney = (amount: number, language: Language) =>
  new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
  }).format(amount);
