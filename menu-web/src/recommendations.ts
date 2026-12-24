import type { Category, Product } from "./types";

function scoreProduct(product: Product): number {
  let score = 0;
  if (product.featured) score += 30;
  if (product.smartBadges?.includes("most_ordered")) score += 20;
  if (product.smartBadges?.includes("most_viewed")) score += 10;
  if (product.smartBadges?.includes("new")) score += 8;
  if (product.discount && product.discount.type !== "none" && product.discount.value > 0) score += 6;
  if (product.image) score += 4;
  return score;
}

/**
 * Selects up to `limit` available recommended products for "Products you may like":
 * 1) Same category (highest featured/popular score first)
 * 2) Sibling subcategories under the same parent category
 * 3) Complementary cross-category bestsellers so recommendations are never empty
 */
export function getRecommendedProducts(
  current: Product,
  allProducts: ReadonlyArray<Product>,
  categories: ReadonlyArray<Category>,
  limit = 4,
): Product[] {
  const candidates = allProducts.filter((item) => item._id !== current._id && item.available);
  if (!candidates.length || limit <= 0) return [];

  const catById = new Map(categories.map((cat) => [cat._id, cat]));
  const currentCat = catById.get(current.categoryId);
  const currentFamilyId = currentCat?.parentId || current.categoryId;

  const sameCategory: Product[] = [];
  const sameFamily: Product[] = [];
  const otherCategories: Product[] = [];

  for (const item of candidates) {
    if (item.categoryId === current.categoryId) {
      sameCategory.push(item);
      continue;
    }
    const itemCat = catById.get(item.categoryId);
    const itemFamilyId = itemCat?.parentId || item.categoryId;
    if (itemFamilyId === currentFamilyId) {
      sameFamily.push(item);
    } else {
      otherCategories.push(item);
    }
  }

  const byScoreDesc = (a: Product, b: Product) => scoreProduct(b) - scoreProduct(a);
  sameCategory.sort(byScoreDesc);
  sameFamily.sort(byScoreDesc);
  otherCategories.sort(byScoreDesc);

  const combined = [...sameCategory, ...sameFamily, ...otherCategories];
  return combined.slice(0, limit);
}
