import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app.ts";
import { clearAllMenuCache, invalidateMenuCache } from "../src/menu-cache.ts";
import {
  Branding,
  Category,
  Location,
  MenuPublication,
  Offer,
  Product,
  Tenant,
} from "../src/models.ts";

function makeQuery<T>(result: T) {
  const chain: any = {
    sort: () => chain,
    select: () => chain,
    lean: async () => result,
    then: (onFulfilled: any, onRejected: any) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

describe("Public menu version-keyed server cache & ETag revalidation", () => {
  const tenantId = new mongoose.Types.ObjectId();
  let publicationDoc: Record<string, any>;
  let brandingDoc: Record<string, any>;
  let productFindSpy: ReturnType<typeof vi.spyOn>;
  let categoryFindSpy: ReturnType<typeof vi.spyOn>;
  let brandingFindOneSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clearAllMenuCache();

    publicationDoc = {
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      status: "published",
      version: 1,
      cacheVersion: 0,
      updatedAt: new Date("2026-12-07T05:00:00Z"),
    };
    brandingDoc = {
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      businessName: { ar: "وليد الطنطاوي", en: "Waleed Eltantawy" },
      primaryColor: "#186462",
      showProductImages: true,
      showSmartBadges: false,
    };

    vi.spyOn(Tenant, "findOne").mockImplementation(((query: Record<string, any>) => {
      if (query.slug === "waleed-eltantawy" && query.status === "active") {
        return makeQuery({
          _id: tenantId,
          slug: "waleed-eltantawy",
          status: "active",
          name: { ar: "وليد الطنطاوي", en: "Waleed Eltantawy" },
          orderingWhatsapp: "201234567890",
        }) as any;
      }
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(MenuPublication, "findOne").mockImplementation((() => makeQuery(publicationDoc) as any) as any);
    brandingFindOneSpy = vi.spyOn(Branding, "findOne").mockImplementation((() => makeQuery(brandingDoc) as any) as any);
    categoryFindSpy = vi.spyOn(Category, "find").mockImplementation((() => makeQuery([]) as any) as any);
    productFindSpy = vi.spyOn(Product, "find").mockImplementation((() => makeQuery([]) as any) as any);
    vi.spyOn(Location, "find").mockImplementation((() => makeQuery([]) as any) as any);
    vi.spyOn(Offer, "find").mockImplementation((() => makeQuery([]) as any) as any);
  });

  afterEach(() => {
    clearAllMenuCache();
    vi.restoreAllMocks();
  });

  it("caches serialized menu by publication version and serves 304 without re-querying products/categories/branding", async () => {
    const firstRes = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers["cache-control"]).toBe("public, max-age=0, must-revalidate");
    const firstEtag = firstRes.headers.etag;
    expect(firstEtag).toBeTruthy();
    expect(productFindSpy).toHaveBeenCalledTimes(1);
    expect(categoryFindSpy).toHaveBeenCalledTimes(1);
    expect(brandingFindOneSpy).toHaveBeenCalledTimes(1);

    // Second request with matching version hits memory cache -> no additional DB queries
    const secondRes = await request(app)
      .get("/api/public/waleed-eltantawy/menu")
      .set("If-None-Match", firstEtag);
    expect(secondRes.status).toBe(304);
    expect(productFindSpy).toHaveBeenCalledTimes(1);
    expect(categoryFindSpy).toHaveBeenCalledTimes(1);
    expect(brandingFindOneSpy).toHaveBeenCalledTimes(1);
  });

  it("misses cache immediately when publication version increments or cache is invalidated", async () => {
    const res1 = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(res1.status).toBe(200);
    expect(res1.body.branding.primaryColor).toBe("#186462");
    expect(productFindSpy).toHaveBeenCalledTimes(1);

    // Simulate dashboard save/publish bumping version and updating branding
    brandingDoc = { ...brandingDoc, primaryColor: "#cd914d" };
    publicationDoc = { ...publicationDoc, version: 2, updatedAt: new Date("2026-12-07T05:05:00Z") };

    const res2 = await request(app)
      .get("/api/public/waleed-eltantawy/menu")
      .set("If-None-Match", res1.headers.etag);
    expect(res2.status).toBe(200);
    expect(res2.headers.etag).not.toBe(res1.headers.etag);
    expect(res2.body.branding.primaryColor).toBe("#cd914d");
    expect(productFindSpy).toHaveBeenCalledTimes(2);

    // Simulate same-isolate invalidation
    invalidateMenuCache(tenantId);
    const res3 = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(res3.status).toBe(200);
    expect(productFindSpy).toHaveBeenCalledTimes(3);
  });
});
