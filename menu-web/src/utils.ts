import type { Language, LocalizedText, Product } from "./types";

export const DEFAULT_TENANT_SLUG = "waleed-eltantawy";

export function getTenantSlug(pathname?: string): string {
  const rawPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
  const firstSegment = rawPath.split("/").map((part) => part.trim()).filter(Boolean)[0] || "";
  return /^[a-z0-9-]+$/i.test(firstSegment) ? firstSegment.toLowerCase() : DEFAULT_TENANT_SLUG;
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

export const localize = (value: LocalizedText | undefined, language: Language) =>
  value?.[language] || value?.ar || value?.en || "";

export const formatMoney = (amount: number, language: Language) =>
  new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2,
  }).format(amount);
