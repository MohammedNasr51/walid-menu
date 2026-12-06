import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.ts";
import {
  AnalyticsBucket,
  Branding,
  Category,
  Location,
  MenuPublication,
  Offer,
  Order,
  Product,
  Tenant,
} from "../src/models.ts";
import { computeProductSmartBadges, stripLegacySmartTags } from "../src/product-badges.ts";

const makeQuery = <T>(value: T) => ({
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(value),
});

describe("Product smart badges calculation", () => {
  it("computes new, most_ordered, and most_viewed from real timestamps, orders, and views", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    const products = [
      { _id: "p1", createdAt: new Date("2026-12-05T10:00:00Z") }, // 2 days old -> new
      { _id: "p2", createdAt: new Date("2026-10-01T10:00:00Z") }, // old
      { _id: "p3", createdAt: new Date("2026-10-01T10:00:00Z") }, // old
    ];
    const orders = [
      { items: [{ productId: "p2" }] },
      { items: [{ productId: "p2" }] },
      { items: [{ productId: "p3" }] }, // only 1 order (< threshold 2)
    ];
    const viewBuckets = [
      { productId: "p1", count: 8 },
      { productId: "p3", count: 3 }, // < threshold 5
    ];

    const badges = computeProductSmartBadges({ products, orders, viewBuckets, now });
    expect(badges.get("p1")).toEqual(["most_viewed", "new"]);
    expect(badges.get("p2")).toEqual(["most_ordered"]);
    expect(badges.get("p3")).toEqual([]);
  });

  it("strips legacy static popularity/new tags while preserving custom tags", () => {
    const cleaned = stripLegacySmartTags([
      { ar: "جديد", en: "New" },
      { ar: "الأكثر طلبًا", en: "Most Ordered" },
      { ar: "موسمي", en: "Seasonal" },
    ]);
    expect(cleaned).toEqual([{ ar: "موسمي", en: "Seasonal" }]);
  });

  it("respects branding.showSmartBadges toggle on GET /api/public/:slug/menu", async () => {
    const tenantId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();

    vi.spyOn(Tenant, "findOne").mockReturnValue(
      makeQuery({ _id: tenantId, slug: "waleed-eltantawy", status: "active" }) as any,
    );
    vi.spyOn(Category, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(Location, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(MenuPublication, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Offer, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(Product, "find").mockReturnValue(
      makeQuery([
        {
          _id: productId,
          tenantId,
          name: { ar: "تراميسو", en: "Tiramisu" },
          basePrice: 95,
          available: true,
          tags: [{ ar: "الأكثر طلبًا", en: "Best Seller" }],
          createdAt: new Date(),
        },
      ]) as any,
    );

    const orderSpy = vi.spyOn(Order, "find").mockReturnValue(
      makeQuery([{ items: [{ productId }] }, { items: [{ productId }] }]) as any,
    );
    const viewSpy = vi.spyOn(AnalyticsBucket, "find").mockReturnValue(
      makeQuery([{ productId, count: 12 }]) as any,
    );

    // 1. Enabled -> real smartBadges returned, legacy static tag stripped
    vi.spyOn(Branding, "findOne").mockReturnValue(
      makeQuery({ tenantId, showSmartBadges: true }) as any,
    );
    const enabledRes = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(enabledRes.status).toBe(200);
    expect(enabledRes.body.products[0].smartBadges).toEqual(["most_ordered", "most_viewed", "new"]);
    expect(enabledRes.body.products[0].tags).toEqual([]);
    expect(orderSpy).toHaveBeenCalledTimes(1);
    expect(viewSpy).toHaveBeenCalledTimes(1);

    // 2. Disabled -> smartBadges empty and extra queries skipped
    orderSpy.mockClear();
    viewSpy.mockClear();
    vi.spyOn(Branding, "findOne").mockReturnValue(
      makeQuery({ tenantId, showSmartBadges: false }) as any,
    );
    const disabledRes = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(disabledRes.status).toBe(200);
    expect(disabledRes.body.products[0].smartBadges).toEqual([]);
    expect(disabledRes.body.products[0].tags).toEqual([]);
    expect(orderSpy).not.toHaveBeenCalled();
    expect(viewSpy).not.toHaveBeenCalled();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
});
