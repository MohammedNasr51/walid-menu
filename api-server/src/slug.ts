export type NameLike = { ar?: string; en?: string } | null | undefined;

/**
 * Generates a clean, URL-friendly slug from a product's English or Arabic name.
 * Prefers readable ASCII English when present; falls back to Unicode Arabic letters/digits.
 */
export function slugifyProductName(name: NameLike): string {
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

/**
 * Assigns deterministic, unique readable slugs across a list of products.
 */
export function attachUniqueProductSlugs<T extends { _id: unknown; name?: NameLike; slug?: string }>(
  products: T[],
): Array<T & { slug: string }> {
  const counts = new Map<string, number>();

  return products.map((product) => {
    const base = slugifyProductName(product.name) || (product.slug || "").trim() || String(product._id);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    const slug = seen === 0 ? base : `${base}-${seen + 1}`;
    return { ...product, slug };
  });
}
