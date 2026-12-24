import type { Category, Language, LocalizedText, Product } from "./types";

export const DEFAULT_TENANT_SLUG = "waleed-eltantawy";

const RESERVED_ROUTE_SEGMENTS = new Set(["menu", "product", "cart"]);

export type MenuRoute =
  | { view: "landing"; tenantPrefix: string }
  | { view: "menu"; tenantPrefix: string }
  | { view: "cart"; tenantPrefix: string }
  | { view: "product"; productParam: string; tenantPrefix: string };

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function getTenantSlug(pathname?: string): string {
  const rawPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
  const firstSegment = rawPath.split("/").map((part) => part.trim()).filter(Boolean)[0] || "";
  if (!firstSegment || RESERVED_ROUTE_SEGMENTS.has(firstSegment.toLowerCase())) {
    return DEFAULT_TENANT_SLUG;
  }
  return /^[a-z0-9-]+$/i.test(firstSegment) ? firstSegment.toLowerCase() : DEFAULT_TENANT_SLUG;
}

export function parseMenuRoute(pathname?: string, search?: string): MenuRoute {
  const rawPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "/");
  const rawSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const parts = rawPath.split("/").map((part) => part.trim()).filter(Boolean);
  const first = parts[0]?.toLowerCase() || "";

  let tenantPrefix = "";
  let rest = parts;

  if (first && !RESERVED_ROUTE_SEGMENTS.has(first) && /^[a-z0-9-]+$/i.test(first)) {
    tenantPrefix = `/${first}`;
    rest = parts.slice(1);
  }

  const sub = rest[0]?.toLowerCase() || "";
  if (sub === "menu") {
    return { view: "menu", tenantPrefix };
  }
  if (sub === "cart") {
    return { view: "cart", tenantPrefix };
  }
  if (sub === "product" && rest[1]) {
    return { view: "product", productParam: safeDecode(rest[1]), tenantPrefix };
  }

  const params = new URLSearchParams(rawSearch);
  const legacyProduct = params.get("product")?.trim();
  if (legacyProduct) {
    return { view: "product", productParam: legacyProduct, tenantPrefix };
  }

  const hasLegacyMenuFilter = [
    "cat",
    "sub",
    "q",
    "sort",
    "avail",
    "sale",
    "feat",
    "fav",
    "badge",
    "unit",
  ].some((key) => params.has(key));
  if (hasLegacyMenuFilter) {
    return { view: "menu", tenantPrefix };
  }

  return { view: "landing", tenantPrefix };
}

export function buildLandingPath(tenantPrefix = ""): string {
  return tenantPrefix || "/";
}

export function buildMenuPath(tenantPrefix = ""): string {
  return `${tenantPrefix}/menu`;
}

export function buildCartPath(tenantPrefix = ""): string {
  return `${tenantPrefix}/cart`;
}

export function buildProductPath(productSlug: string, tenantPrefix = ""): string {
  return `${tenantPrefix}/product/${encodeURIComponent(productSlug)}`;
}

export function slugifyProductName(name?: Partial<LocalizedText>): string {
  const en = (name?.en || "").trim();
  const ar = (name?.ar || "").trim();

  if (en) {
    const ascii = en
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
    if (ascii) return ascii;
  }

  if (ar) {
    const unicode = ar
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
    if (unicode) return unicode;
  }

  return "";
}

export function getProductSlug(product: Pick<Product, "_id" | "name" | "slug">, allProducts: ReadonlyArray<Pick<Product, "_id" | "name" | "slug">> = []): string {
  if (product.slug?.trim()) return product.slug.trim();
  const base = slugifyProductName(product.name) || product._id;
  if (!allProducts.length) return base;

  let occurrence = 0;
  for (const candidate of allProducts) {
    const candidateBase = candidate.slug?.trim() || slugifyProductName(candidate.name) || candidate._id;
    if (candidateBase === base) {
      occurrence += 1;
      if (candidate._id === product._id) {
        return occurrence === 1 ? base : `${base}-${occurrence}`;
      }
    }
  }
  return base;
}

export function findProductByParam(param: string, products: ReadonlyArray<Product>): Product | undefined {
  const target = param.trim();
  if (!target) return undefined;
  const lower = target.toLowerCase();
  return (
    products.find((p) => getProductSlug(p, products).toLowerCase() === lower) ||
    products.find((p) => p._id === target)
  );
}

export function getCategorySlug(
  category: Pick<Category, "_id" | "name">,
  allCategories: ReadonlyArray<Pick<Category, "_id" | "name">> = [],
): string {
  const base = slugifyProductName(category.name) || "category";
  if (!allCategories.length) return base;

  let occurrence = 0;
  for (const candidate of allCategories) {
    const candidateBase = slugifyProductName(candidate.name) || "category";
    if (candidateBase === base) {
      occurrence += 1;
      if (candidate._id === category._id) {
        return occurrence === 1 ? base : `${base}-${occurrence}`;
      }
    }
  }
  return base;
}

export function findCategoryByParam(
  param: string,
  categories: ReadonlyArray<Category>,
): Category | undefined {
  const target = param.trim();
  if (!target) return undefined;
  const lower = target.toLowerCase();
  return (
    categories.find((c) => getCategorySlug(c, categories).toLowerCase() === lower) ||
    categories.find((c) => c._id === target)
  );
}

export const localize = (value: LocalizedText | undefined, language: Language) =>
  value?.[language] || value?.ar || value?.en || "";

export const formatMoney = (amount: number, language: Language) =>
  new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
  }).format(amount);
