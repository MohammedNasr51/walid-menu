import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import { errorHandler } from "../src/middleware/error-handler.ts";
import { AnalyticsBucket, Feedback, Order, Product, Tenant, User } from "../src/models.ts";
import { createPublicInsightsRouter, toUtcBucketDate } from "../src/routes/public-insights.routes.ts";

const makeQuery = <T>(value: T) => {
  const query: any = {
    sort: vi.fn().mockImplementation((sortSpec: Record<string, number>) => {
      if (Array.isArray(value) && sortSpec?.createdAt === -1) {
        const sorted = [...value].sort(
          (a: any, b: any) =>
            new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
        );
        return makeQuery(sorted);
      }
      return makeQuery(value);
    }),
    lean: vi.fn().mockResolvedValue(value),
    then: (resolve: (v: T) => void, reject?: (e: any) => void) =>
      Promise.resolve(value).then(resolve, reject),
  };
  return query;
};

describe("Phase B: analytics events, feedback, and dashboard insights", () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const ownerAId = new mongoose.Types.ObjectId();
  const editorAId = new mongoose.Types.ObjectId();
  const disabledAId = new mongoose.Types.ObjectId();
  const mustChangeAId = new mongoose.Types.ObjectId();

  const prodA1Id = new mongoose.Types.ObjectId();
  const prodA2Id = new mongoose.Types.ObjectId();
  const prodB1Id = new mongoose.Types.ObjectId();

  let bucketsStore: Record<string, any>[];
  let feedbackStore: Record<string, any>[];
  let ordersStore: Record<string, any>[];
  let productsStore: Record<string, any>[];

  let ownerACookie: string;
  let editorACookie: string;
  let disabledACookie: string;
  let mustChangeACookie: string;

  beforeEach(() => {
    bucketsStore = [];
    feedbackStore = [];
    ordersStore = [];

    productsStore = [
      {
        _id: prodA1Id,
        tenantId: tenantAId,
        name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
        salesUnit: "kg",
        basePrice: 240,
        deletedAt: null,
      },
      {
        _id: prodA2Id,
        tenantId: tenantAId,
        name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
        salesUnit: "piece",
        basePrice: 120,
        deletedAt: null,
      },
      {
        _id: prodB1Id,
        tenantId: tenantBId,
        name: { ar: "منتج مطعم آخر", en: "Foreign Product" },
        salesUnit: "piece",
        basePrice: 80,
        deletedAt: null,
      },
    ];

    const users = [
      { _id: ownerAId, tenantId: tenantAId, name: "Owner A", email: "owner@a.test", role: "owner", active: true, mustChangePassword: false, tokenVersion: 0 },
      { _id: editorAId, tenantId: tenantAId, name: "Editor A", email: "editor@a.test", role: "editor", active: true, mustChangePassword: false, tokenVersion: 0 },
      { _id: disabledAId, tenantId: tenantAId, name: "Disabled", email: "dis@a.test", role: "editor", active: false, mustChangePassword: false, tokenVersion: 0 },
      { _id: mustChangeAId, tenantId: tenantAId, name: "Temp", email: "temp@a.test", role: "editor", active: true, mustChangePassword: true, tokenVersion: 0 },
    ];

    ownerACookie = `menu_session=${jwt.sign({ sub: ownerAId.toString(), tv: 0 }, env.jwtSecret)}`;
    editorACookie = `menu_session=${jwt.sign({ sub: editorAId.toString(), tv: 0 }, env.jwtSecret)}`;
    disabledACookie = `menu_session=${jwt.sign({ sub: disabledAId.toString(), tv: 0 }, env.jwtSecret)}`;
    mustChangeACookie = `menu_session=${jwt.sign({ sub: mustChangeAId.toString(), tv: 0 }, env.jwtSecret)}`;

    vi.spyOn(User, "findById").mockImplementation(((id: any) => {
      const found = users.find((u) => String(u._id) === String(id));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Tenant, "findOne").mockImplementation(((filter: Record<string, any>) => {
      if (filter.slug === "waleed-eltantawy" && filter.status === "active") {
        return makeQuery({ _id: tenantAId, slug: "waleed-eltantawy", status: "active" });
      }
      if (filter.slug === "other-cafe" && filter.status === "active") {
        return makeQuery({ _id: tenantBId, slug: "other-cafe", status: "active" });
      }
      return makeQuery(null);
    }) as any);

    vi.spyOn(Product, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = productsStore.find(
        (p) =>
          String(p._id) === String(filter._id) &&
          String(p.tenantId) === String(filter.tenantId) &&
          p.deletedAt === null,
      );
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Product, "find").mockImplementation(((filter: Record<string, any>) => {
      const ids = filter._id?.$in ? filter._id.$in.map((id: any) => String(id)) : null;
      const matched = productsStore.filter(
        (p) =>
          String(p.tenantId) === String(filter.tenantId) &&
          (!ids || ids.includes(String(p._id))),
      );
      return makeQuery(matched.map((p) => ({ ...p })));
    }) as any);

    vi.spyOn(AnalyticsBucket, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      const idx = bucketsStore.findIndex(
        (b) =>
          String(b.tenantId) === String(filter.tenantId) &&
          b.bucketDate === filter.bucketDate &&
          b.type === filter.type &&
          String(b.productId ?? "") === String(filter.productId ?? ""),
      );
      const inc = update.$inc?.count ?? 1;
      if (idx === -1) {
        const created = {
          _id: new mongoose.Types.ObjectId(),
          tenantId: filter.tenantId,
          bucketDate: filter.bucketDate,
          type: filter.type,
          productId: filter.productId ?? null,
          count: inc,
        };
        bucketsStore.push(created);
        return makeQuery({ ...created });
      }
      bucketsStore[idx].count += inc;
      return makeQuery({ ...bucketsStore[idx] });
    }) as any);

    vi.spyOn(AnalyticsBucket, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = bucketsStore.filter((b) => {
        if (String(b.tenantId) !== String(filter.tenantId)) return false;
        if (filter.bucketDate?.$gte && b.bucketDate < filter.bucketDate.$gte) return false;
        if (filter.bucketDate?.$lte && b.bucketDate > filter.bucketDate.$lte) return false;
        return true;
      });
      return makeQuery(matched.map((b) => ({ ...b })));
    }) as any);

    vi.spyOn(Order, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = ordersStore.filter((o) => {
        if (String(o.tenantId) !== String(filter.tenantId)) return false;
        const ts = new Date(o.createdAt).getTime();
        if (filter.createdAt?.$gte && ts < filter.createdAt.$gte.getTime()) return false;
        if (filter.createdAt?.$lte && ts > filter.createdAt.$lte.getTime()) return false;
        return true;
      });
      return makeQuery(matched.map((o) => ({ ...o })));
    }) as any);

    vi.spyOn(Feedback, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(Date.now() + feedbackStore.length * 1000),
        ...doc,
      };
      feedbackStore.push(created);
      return created;
    }) as any);

    vi.spyOn(Feedback, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = feedbackStore.filter((f) => {
        if (String(f.tenantId) !== String(filter.tenantId)) return false;
        const ts = new Date(f.createdAt).getTime();
        if (filter.createdAt?.$gte && ts < filter.createdAt.$gte.getTime()) return false;
        if (filter.createdAt?.$lte && ts > filter.createdAt.$lte.getTime()) return false;
        return true;
      });
      return makeQuery(matched.map((f) => ({ ...f })));
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records anonymous tenant-scoped events and rejects invalid/foreign products or PII fields", async () => {
    const today = toUtcBucketDate();

    const menuView = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "menu_view", locale: "ar" });
    expect(menuView.status).toBe(202);
    expect(menuView.body).toEqual({ recorded: true, type: "menu_view", bucketDate: today });

    const prodView = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "product_view", productId: prodA1Id.toString() });
    expect(prodView.status).toBe(202);

    const addCart = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "add_to_cart", productId: prodA1Id.toString() });
    expect(addCart.status).toBe(202);

    const checkoutClick = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "checkout_click" });
    expect(checkoutClick.status).toBe(202);

    // Reject foreign tenant productId
    const foreignProd = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "product_view", productId: prodB1Id.toString() });
    expect(foreignProd.status).toBe(400);
    expect(JSON.stringify(foreignProd.body)).not.toContain("Foreign Product");

    // Reject missing productId on product_view
    const missingProd = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "add_to_cart" });
    expect(missingProd.status).toBe(400);

    // Reject productId on menu_view
    const extraProdOnMenu = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "menu_view", productId: prodA1Id.toString() });
    expect(extraProdOnMenu.status).toBe(400);

    // Reject PII/unknown fields
    const piiAttempt = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .send({ type: "menu_view", phone: "01001234567", name: "Customer" });
    expect(piiAttempt.status).toBe(400);

    // Reject unknown slug
    const unknownTenant = await request(app)
      .post("/api/public/does-not-exist/events")
      .send({ type: "menu_view" });
    expect(unknownTenant.status).toBe(404);

    expect(bucketsStore).toHaveLength(4);
  });

  it("records only local-region events (Manzalah, Dakahlia & nearby cities) and ignores outside visitors", async () => {
    // Outside Egypt -> ignored
    const outsideCountry = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .set("cf-ipcountry", "US")
      .send({ type: "menu_view" });
    expect(outsideCountry.status).toBe(202);
    expect(outsideCountry.body.recorded).toBe(false);
    expect(outsideCountry.body.reason).toBe("outside_region");

    // Inside Egypt but far city (Alexandria) -> ignored
    const farCity = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .set("cf-ipcountry", "EG")
      .set("cf-ipcity", "Alexandria")
      .set("cf-region", "Alexandria")
      .set("cf-iplatitude", "31.2001")
      .set("cf-iplongitude", "29.9187")
      .send({ type: "menu_view" });
    expect(farCity.status).toBe(202);
    expect(farCity.body.recorded).toBe(false);

    // El-Manzalah, Dakahlia -> recorded
    const manzalah = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .set("cf-ipcountry", "EG")
      .set("cf-ipcity", "Al Manzilah")
      .set("cf-region", "Dakahlia")
      .set("cf-iplatitude", "31.1581")
      .set("cf-iplongitude", "31.9369")
      .send({ type: "menu_view" });
    expect(manzalah.status).toBe(202);
    expect(manzalah.body.recorded).toBe(true);

    // Nearby city (Damietta ~35km away) -> recorded
    const damietta = await request(app)
      .post("/api/public/waleed-eltantawy/events")
      .set("cf-ipcountry", "EG")
      .set("cf-ipcity", "Damietta")
      .set("cf-iplatitude", "31.4175")
      .set("cf-iplongitude", "31.8144")
      .send({ type: "menu_view" });
    expect(damietta.status).toBe(202);
    expect(damietta.body.recorded).toBe(true);

    expect(bucketsStore).toHaveLength(1);
    expect(bucketsStore[0].count).toBe(2);
  });

  it("accepts anonymous feedback up to 500 chars and rejects invalid ratings, long comments, or PII fields", async () => {
    const okRes = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "better", comment: "  المنيو ممتاز وسريع <script>  ", locale: "ar" });
    expect(okRes.status).toBe(201);
    expect(okRes.body).toEqual({
      id: expect.any(String),
      rating: "better",
      createdAt: expect.any(String),
    });
    expect(feedbackStore[0].comment).toBe("المنيو ممتاز وسريع script");
    expect(feedbackStore[0].allowPublicReview).toBe(false);
    expect(feedbackStore[0]).not.toHaveProperty("name");
    expect(feedbackStore[0]).not.toHaveProperty("phone");

    // Rating without comment is allowed
    const noComment = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "same" });
    expect(noComment.status).toBe(201);

    // Comment > 500 chars rejected
    const tooLong = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "worse", comment: "x".repeat(501) });
    expect(tooLong.status).toBe(400);

    // Invalid rating rejected
    const invalidRating = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "awesome" });
    expect(invalidRating.status).toBe(400);

    // Optional name & phone accepted for follow-up on issues, while unknown fields like email remain rejected
    const withContact = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({
        rating: "worse",
        comment: "الموقع بطيء على موبايلي",
        name: "أحمد محمود",
        phone: "01012345678",
        allowPublicReview: true,
        locale: "ar",
      });
    expect(withContact.status).toBe(201);
    expect(feedbackStore[2].allowPublicReview).toBe(true);

    const invalidConsent = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "better", allowPublicReview: "yes" });
    expect(invalidConsent.status).toBe(400);

    const invalidPhone = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "worse", phone: "abc" });
    expect(invalidPhone.status).toBe(400);

    // Unknown fields like email rejected by strict schema
    const piiFeedback = await request(app)
      .post("/api/public/waleed-eltantawy/feedback")
      .send({ rating: "better", email: "user@example.com" });
    expect(piiFeedback.status).toBe(400);
  });

  it("does not let staff publish feedback without the customer's explicit opt-in", async () => {
    const feedbackId = new mongoose.Types.ObjectId();
    feedbackStore.push({
      _id: feedbackId,
      tenantId: tenantAId,
      rating: "better",
      comment: "Private feedback",
      approvedForPublic: false,
      allowPublicReview: false,
    });
    vi.spyOn(Feedback, "findOne").mockImplementation((() => makeQuery(feedbackStore[0])) as any);

    const response = await request(app)
      .patch(`/api/dashboard/feedback/${feedbackId}/approval`)
      .set("Cookie", ownerACookie)
      .send({ approved: true });

    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(/consent|permission/i);
    expect(feedbackStore[0].approvedForPublic).toBe(false);
  });

  it("enforces rate limits on public events and public feedback endpoints with 429", async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(
      "/api/public",
      createPublicInsightsRouter({
        eventWindowMs: 60_000,
        eventLimit: 2,
        feedbackWindowMs: 60_000,
        feedbackLimit: 2,
      }),
    );
    testApp.use(errorHandler);

    expect((await request(testApp).post("/api/public/waleed-eltantawy/events").send({ type: "menu_view" })).status).toBe(202);
    expect((await request(testApp).post("/api/public/waleed-eltantawy/events").send({ type: "menu_view" })).status).toBe(202);
    const eventLimited = await request(testApp).post("/api/public/waleed-eltantawy/events").send({ type: "menu_view" });
    expect(eventLimited.status).toBe(429);
    expect(eventLimited.body.message).toBeTruthy();

    expect((await request(testApp).post("/api/public/waleed-eltantawy/feedback").send({ rating: "better" })).status).toBe(201);
    expect((await request(testApp).post("/api/public/waleed-eltantawy/feedback").send({ rating: "same" })).status).toBe(201);
    const feedbackLimited = await request(testApp).post("/api/public/waleed-eltantawy/feedback").send({ rating: "worse" });
    expect(feedbackLimited.status).toBe(429);
    expect(feedbackLimited.body.message).toBeTruthy();
  });

  it("returns tenant-scoped analytics with mostRequestedProducts derived strictly from saved order snapshots", async () => {
    // Seed Tenant A and Tenant B buckets & orders
    bucketsStore.push(
      { tenantId: tenantAId, bucketDate: "2026-11-27", type: "menu_view", productId: null, count: 40 },
      { tenantId: tenantAId, bucketDate: "2026-11-28", type: "menu_view", productId: null, count: 60 },
      { tenantId: tenantAId, bucketDate: "2026-11-28", type: "product_view", productId: prodA2Id, count: 50 },
      { tenantId: tenantAId, bucketDate: "2026-11-28", type: "add_to_cart", productId: prodA2Id, count: 25 },
      { tenantId: tenantAId, bucketDate: "2026-11-28", type: "checkout_click", productId: null, count: 14 },
      // Tenant B noise — must never appear in Tenant A's analytics
      { tenantId: tenantBId, bucketDate: "2026-11-28", type: "menu_view", productId: null, count: 999 },
      { tenantId: tenantBId, bucketDate: "2026-11-28", type: "product_view", productId: prodB1Id, count: 500 },
    );

    ordersStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantAId,
        status: "confirmed",
        createdAt: new Date("2026-11-28T02:00:00.000Z"),
        items: [
          { productId: prodA1Id, name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" }, salesUnit: "kg", quantity: 0.5 },
        ],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantAId,
        status: "whatsapp_opened",
        createdAt: new Date("2026-11-28T03:00:00.000Z"),
        items: [
          { productId: prodA1Id, name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" }, salesUnit: "kg", quantity: 1 },
        ],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantAId,
        status: "cancelled",
        createdAt: new Date("2026-11-28T04:00:00.000Z"),
        items: [
          { productId: prodA1Id, name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" }, salesUnit: "kg", quantity: 0.5 },
        ],
      },
      // Foreign tenant order
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantBId,
        status: "confirmed",
        createdAt: new Date("2026-11-28T04:00:00.000Z"),
        items: [
          { productId: prodB1Id, name: { ar: "منتج مطعم آخر", en: "Foreign Product" }, salesUnit: "piece", quantity: 10 },
        ],
      },
    );

    // Auth checks
    expect((await request(app).get("/api/dashboard/analytics")).status).toBe(401);
    expect((await request(app).get("/api/dashboard/analytics").set("Cookie", disabledACookie)).status).toBe(401);
    expect((await request(app).get("/api/dashboard/analytics").set("Cookie", mustChangeACookie)).status).toBe(403);

    // Invalid date range checks
    expect(
      (await request(app).get("/api/dashboard/analytics?from=2026-11-29&to=2026-11-28").set("Cookie", ownerACookie)).status,
    ).toBe(400);
    expect(
      (await request(app).get("/api/dashboard/analytics?from=2026-02-31&to=2026-11-28").set("Cookie", ownerACookie)).status,
    ).toBe(400);

    const res = await request(app)
      .get("/api/dashboard/analytics?from=2026-11-27&to=2026-11-28")
      .set("Cookie", editorACookie);

    expect(res.status).toBe(200);
    expect(res.body.range).toEqual({ from: "2026-11-27", to: "2026-11-28" });
    expect(res.body.summary).toEqual({
      menuViews: 100,
      productViews: 50,
      addToCart: 25,
      checkoutClicks: 14,
      orderStarts: 3,
      confirmedOrders: 1,
      cancelledOrders: 1,
      pendingOrders: 1,
    });

    // mostRequestedProducts comes ONLY from saved Order snapshots (prodA1), NOT clicks on prodA2 or Tenant B!
    expect(res.body.mostRequestedProducts).toEqual([
      {
        productId: prodA1Id.toString(),
        name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
        salesUnit: "kg",
        orderCount: 3,
        confirmedOrderCount: 1,
        totalQuantity: 2,
        confirmedQuantity: 0.5,
      },
    ]);

    expect(res.body.productInterest).toEqual([
      {
        productId: prodA2Id.toString(),
        name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
        productViews: 50,
        addToCart: 25,
      },
    ]);

    expect(JSON.stringify(res.body)).not.toContain("Foreign Product");
  });

  it("returns tenant-scoped feedback aggregates, percentages, and newest-first comments", async () => {
    feedbackStore.push(
      { _id: new mongoose.Types.ObjectId(), tenantId: tenantAId, rating: "better", comment: "تعليق قديم", locale: "ar", createdAt: new Date("2026-11-27T10:00:00Z") },
      { _id: new mongoose.Types.ObjectId(), tenantId: tenantAId, rating: "better", comment: "", locale: "ar", createdAt: new Date("2026-11-27T11:00:00Z") },
      { _id: new mongoose.Types.ObjectId(), tenantId: tenantAId, rating: "same", comment: "جيد لكن يحتاج صور أكثر", locale: "ar", createdAt: new Date("2026-11-28T01:00:00Z") },
      { _id: new mongoose.Types.ObjectId(), tenantId: tenantAId, rating: "worse", comment: "أفضل الورقي", locale: "ar", createdAt: new Date("2026-11-28T02:00:00Z") },
      { _id: new mongoose.Types.ObjectId(), tenantId: tenantBId, rating: "better", comment: "تعليق مطعم آخر سري", locale: "ar", createdAt: new Date("2026-11-28T03:00:00Z") },
    );

    expect((await request(app).get("/api/dashboard/feedback")).status).toBe(401);

    const res = await request(app)
      .get("/api/dashboard/feedback")
      .set("Cookie", ownerACookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    expect(res.body.counts).toEqual({ better: 2, same: 1, worse: 1 });
    expect(res.body.percentages).toEqual({ better: 50, same: 25, worse: 25 });
    expect(res.body.recentComments).toHaveLength(3);
    expect(res.body.recentComments.map((c: any) => c.comment)).toEqual([
      "أفضل الورقي",
      "جيد لكن يحتاج صور أكثر",
      "تعليق قديم",
    ]);
    expect(JSON.stringify(res.body)).not.toContain("تعليق مطعم آخر سري");
  });
});
