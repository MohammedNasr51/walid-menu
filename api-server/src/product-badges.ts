export type SmartBadgeKey = "new" | "most_ordered" | "most_viewed";

const NEW_PRODUCT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MIN_ORDERS_FOR_BADGE = 2;
const MIN_VIEWS_FOR_BADGE = 5;
const TOP_BADGE_LIMIT = 5;

const LEGACY_SMART_TAG_RE = /^(?:جديد|جديدنا|الأكثر\s*طلب[ااً]|الاكثر\s*طلب[ااً]|الأكثر\s*مشاهدة|الاكثر\s*مشاهدة|new|most\s*ordered|best\s*seller|bestseller|popular|most\s*viewed)$/i;

export function stripLegacySmartTags<T extends { ar?: string; en?: string }>(tags?: T[] | null): T[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((tag) => {
    const ar = (tag?.ar ?? "").trim();
    const en = (tag?.en ?? "").trim();
    if (ar && LEGACY_SMART_TAG_RE.test(ar)) return false;
    if (en && LEGACY_SMART_TAG_RE.test(en)) return false;
    return true;
  });
}

export function getSmartBadgeCutoffDates(now: Date = new Date()): {
  thirtyDaysAgo: Date;
  thirtyDaysAgoBucket: string;
} {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const year = thirtyDaysAgo.getUTCFullYear();
  const month = String(thirtyDaysAgo.getUTCMonth() + 1).padStart(2, "0");
  const day = String(thirtyDaysAgo.getUTCDate()).padStart(2, "0");
  return {
    thirtyDaysAgo,
    thirtyDaysAgoBucket: `${year}-${month}-${day}`,
  };
}

export function computeProductSmartBadges(params: {
  products: Array<{ _id: unknown; createdAt?: Date | string | null }>;
  orders: Array<{ items?: Array<{ productId?: unknown }> }>;
  viewBuckets: Array<{ productId?: unknown; count?: number }>;
  now?: Date;
}): Map<string, SmartBadgeKey[]> {
  const { products, orders, viewBuckets, now = new Date() } = params;
  const nowMs = now.getTime();

  const orderCounts = new Map<string, number>();
  for (const order of orders) {
    const seenInOrder = new Set<string>();
    for (const item of order.items ?? []) {
      const id = item?.productId ? String(item.productId) : "";
      if (!id || seenInOrder.has(id)) continue;
      seenInOrder.add(id);
      orderCounts.set(id, (orderCounts.get(id) ?? 0) + 1);
    }
  }

  const viewCounts = new Map<string, number>();
  for (const bucket of viewBuckets) {
    const id = bucket?.productId ? String(bucket.productId) : "";
    const count = Number(bucket?.count ?? 0);
    if (!id || !Number.isFinite(count) || count <= 0) continue;
    viewCounts.set(id, (viewCounts.get(id) ?? 0) + count);
  }

  const productIds = new Set(products.map((p) => String(p._id)));

  const topOrdered = new Set(
    Array.from(orderCounts.entries())
      .filter(([id, count]) => productIds.has(id) && count >= MIN_ORDERS_FOR_BADGE)
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_BADGE_LIMIT)
      .map(([id]) => id),
  );

  const topViewed = new Set(
    Array.from(viewCounts.entries())
      .filter(([id, count]) => productIds.has(id) && count >= MIN_VIEWS_FOR_BADGE)
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP_BADGE_LIMIT)
      .map(([id]) => id),
  );

  const result = new Map<string, SmartBadgeKey[]>();
  for (const product of products) {
    const id = String(product._id);
    const badges: SmartBadgeKey[] = [];

    if (topOrdered.has(id)) badges.push("most_ordered");
    if (topViewed.has(id)) badges.push("most_viewed");

    if (product.createdAt) {
      const createdMs = new Date(product.createdAt).getTime();
      if (!Number.isNaN(createdMs) && nowMs - createdMs >= 0 && nowMs - createdMs <= NEW_PRODUCT_WINDOW_MS) {
        badges.push("new");
      }
    }

    result.set(id, badges);
  }

  return result;
}
