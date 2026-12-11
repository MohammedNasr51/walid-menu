import type { PageId } from "./types";

export const VALID_PAGE_IDS: readonly PageId[] = [
  "overview",
  "orders",
  "categories",
  "products",
  "offers",
  "feedback",
  "analytics",
  "branding",
  "locations",
  "ordering-settings",
  "qr",
  "staff",
  "roles",
  "audit-logs",
  "account",
] as const;

const VALID_PAGE_SET = new Set<string>(VALID_PAGE_IDS);

export const PAGE_TITLES: Record<PageId, string> = {
  overview: "نظرة عامة",
  orders: "الطلبات",
  categories: "الأقسام",
  products: "المنتجات",
  offers: "العروض",
  feedback: "آراء العملاء",
  analytics: "التحليلات",
  branding: "الهوية والتصميم",
  locations: "الفروع والمواعيد",
  "ordering-settings": "واتساب والسوشيال",
  qr: "رمز QR للمنيو",
  staff: "الموظفون",
  roles: "الأدوار والصلاحيات",
  "audit-logs": "سجل النشاط",
  account: "حسابي",
};

export function pageToPath(page: PageId): string {
  return `/${page}`;
}

export function getPageFromPathname(pathname: string): PageId {
  const cleaned = (pathname || "")
    .replace(/^\/+|\/+$/g, "")
    .split("/")[0]
    ?.toLowerCase();
  if (!cleaned) return "overview";
  if (VALID_PAGE_SET.has(cleaned)) return cleaned as PageId;
  return "overview";
}

export function readCurrentRoutePage(): PageId {
  if (typeof window === "undefined") return "overview";
  return getPageFromPathname(window.location.pathname);
}

export function syncBrowserUrl(page: PageId, mode: "push" | "replace" = "push"): void {
  if (typeof window === "undefined") return;
  const targetPath = pageToPath(page);
  const currentSearch = window.location.search || "";
  const currentHash = window.location.hash || "";
  const nextUrl = `${targetPath}${currentSearch}${currentHash}`;
  if (window.location.pathname === targetPath) return;
  try {
    if (mode === "replace") {
      window.history.replaceState({ page }, "", nextUrl);
    } else {
      window.history.pushState({ page }, "", nextUrl);
    }
  } catch {
    /* Ignore history API errors in restricted environments */
  }
}
