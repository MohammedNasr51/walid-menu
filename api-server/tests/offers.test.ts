import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import {
  AuditLog,
  Branding,
  Category,
  Location,
  MenuPublication,
  Offer,
  Order,
  Product,
  Tenant,
  User,
} from "../src/models.ts";
import { applyOfferDiscountToLineTotals } from "../src/offer-pricing.ts";

const makeQuery = <T>(value: T) => {
  const query: any = {
    sort: vi.fn().mockImplementation((sortSpec: any) => {
      if (Array.isArray(value) && sortSpec && typeof sortSpec === "object" && sortSpec.sortOrder === 1) {
        const sorted = [...value].sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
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

describe("Phase C: offers API, tenant ownership, scheduling, and server-side discount pricing", () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const ownerAId = new mongoose.Types.ObjectId();
  const editorAId = new mongoose.Types.ObjectId();

  const kgProductId = new mongoose.Types.ObjectId();
  const pieceProductId = new mongoose.Types.ObjectId();
  const unavailableProductId = new mongoose.Types.ObjectId();
  const foreignProductId = new mongoose.Types.ObjectId();

  let offersStore: Record<string, any>[];
  let productsStore: Record<string, any>[];
  let ordersStore: Record<string, any>[];
  let auditLogs: Record<string, any>[];

  let ownerACookie: string;
  let editorACookie: string;

  beforeEach(() => {
    offersStore = [];
    ordersStore = [];
    auditLogs = [];

    productsStore = [
      {
        _id: kgProductId,
        tenantId: tenantAId,
        categoryId,
        name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
        basePrice: 200,
        salesUnit: "kg",
        available: true,
        deletedAt: null,
        variantGroups: [],
        extraGroups: [],
      },
      {
        _id: pieceProductId,
        tenantId: tenantAId,
        categoryId,
        name: { ar: "كنافة مانجو", en: "Mango Kunafa" },
        basePrice: 100,
        salesUnit: "piece",
        available: true,
        deletedAt: null,
        variantGroups: [
          {
            name: { ar: "الحجم", en: "Size" },
            type: "single",
            required: true,
            choices: [
              { name: { ar: "صغير", en: "Small" }, priceDelta: 0 },
              { name: { ar: "كبير", en: "Large" }, priceDelta: 20 },
            ],
          },
        ],
        extraGroups: [],
      },
      {
        _id: unavailableProductId,
        tenantId: tenantAId,
        categoryId,
        name: { ar: "صنف غير متاح", en: "Unavailable Item" },
        basePrice: 80,
        salesUnit: "piece",
        available: false,
        deletedAt: null,
        variantGroups: [],
        extraGroups: [],
      },
      {
        _id: foreignProductId,
        tenantId: tenantBId,
        categoryId,
        name: { ar: "صنف مطعم آخر", en: "Foreign Product" },
        basePrice: 50,
        salesUnit: "piece",
        available: true,
        deletedAt: null,
        variantGroups: [],
        extraGroups: [],
      },
    ];

    const users = [
      { _id: ownerAId, tenantId: tenantAId, name: "Owner A", email: "owner@a.test", role: "owner", active: true, mustChangePassword: false, tokenVersion: 0 },
      { _id: editorAId, tenantId: tenantAId, name: "Editor A", email: "editor@a.test", role: "editor", active: true, mustChangePassword: false, tokenVersion: 0 },
    ];

    ownerACookie = `menu_session=${jwt.sign({ sub: ownerAId.toString(), tv: 0 }, env.jwtSecret)}`;
    editorACookie = `menu_session=${jwt.sign({ sub: editorAId.toString(), tv: 0 }, env.jwtSecret)}`;

    vi.spyOn(User, "findById").mockImplementation(((id: any) => {
      const found = users.find((u) => String(u._id) === String(id));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Tenant, "findOne").mockImplementation(((filter: Record<string, any>) => {
      if (filter.slug === "waleed-eltantawy" && filter.status === "active") {
        return makeQuery({
          _id: tenantAId,
          slug: "waleed-eltantawy",
          status: "active",
          orderingWhatsapp: "201280001553",
        });
      }
      return makeQuery(null);
    }) as any);

    vi.spyOn(Branding, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Category, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(Location, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(MenuPublication, "findOne").mockReturnValue(makeQuery(null) as any);

    vi.spyOn(Product, "find").mockImplementation(((filter: Record<string, any>) => {
      const ids = filter._id?.$in ? filter._id.$in.map((id: any) => String(id)) : null;
      const matched = productsStore.filter(
        (p) =>
          String(p.tenantId) === String(filter.tenantId) &&
          p.deletedAt === null &&
          (!ids || ids.includes(String(p._id))),
      );
      return makeQuery(matched.map((p) => ({ ...p })));
    }) as any);

    vi.spyOn(Offer, "find").mockImplementation(((filter: Record<string, any>) => {
      const ids = filter._id?.$in ? filter._id.$in.map((id: any) => String(id)) : null;
      const matched = offersStore.filter((o) => {
        if (String(o.tenantId) !== String(filter.tenantId)) return false;
        if (filter.active !== undefined && o.active !== filter.active) return false;
        if (ids && !ids.includes(String(o._id))) return false;
        return true;
      });
      return makeQuery(matched.map((o) => ({ ...o })));
    }) as any);

    vi.spyOn(Offer, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = offersStore.find(
        (o) =>
          String(o._id) === String(filter._id) &&
          String(o.tenantId) === String(filter.tenantId),
      );
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Offer, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      };
      offersStore.push(created);
      return created;
    }) as any);

    vi.spyOn(Offer, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      const idx = offersStore.findIndex(
        (o) =>
          String(o._id) === String(filter._id) &&
          String(o.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      offersStore[idx] = { ...offersStore[idx], ...(update.$set ?? {}), updatedAt: new Date() };
      return makeQuery({ ...offersStore[idx] });
    }) as any);

    vi.spyOn(Offer, "findOneAndDelete").mockImplementation(((filter: Record<string, any>) => {
      const idx = offersStore.findIndex(
        (o) =>
          String(o._id) === String(filter._id) &&
          String(o.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      const [removed] = offersStore.splice(idx, 1);
      return makeQuery({ ...removed });
    }) as any);

    vi.spyOn(Order, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Order, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        ...doc,
      };
      ordersStore.push(created);
      return created;
    }) as any);

    vi.spyOn(AuditLog, "create").mockImplementation((async (entry: Record<string, any>) => {
      auditLogs.push(entry);
      return entry;
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("allocates percentage and fixed offer discounts across lines with exact 2-decimal precision", () => {
    const pct = applyOfferDiscountToLineTotals([100, 120], { type: "percentage", value: 15 });
    expect(pct).toEqual({
      lineDiscounts: [15, 18],
      lineTotals: [85, 102],
      regularTotal: 220,
      discountAmount: 33,
      offerTotal: 187,
    });

    // Fixed 10 EGP across three equal 33.33 lines -> zero rounding drift (3.33 + 3.33 + 3.34 = 10)
    const fixed = applyOfferDiscountToLineTotals([33.33, 33.33, 33.34], { type: "fixed", value: 10 });
    expect(fixed.regularTotal).toBe(100);
    expect(fixed.discountAmount).toBe(10);
    expect(fixed.offerTotal).toBe(90);
    expect(fixed.lineDiscounts.reduce((a, b) => a + b, 0)).toBeCloseTo(10, 2);

    // Fixed discount greater than regular total is capped at regularTotal
    const capped = applyOfferDiscountToLineTotals([40], { type: "fixed", value: 99 });
    expect(capped.offerTotal).toBe(0);
    expect(capped.discountAmount).toBe(40);
  });

  it("lets owner/editor create, edit, schedule, reorder, disable, and delete offers with audit logs and two-decimal kg quantities", async () => {
    const now = Date.now();
    const validFrom = new Date(now).toISOString();
    const validTo = new Date(now + 86_400_000).toISOString();

    // Editor creates offer with two-decimal kg quantity (0.35 kg) and preselected required choice
    const create1 = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", editorACookie)
      .send({
        title: { ar: "عرض السعادة", en: "Happiness Offer" },
        description: { ar: "تشكيلة مميزة", en: "Special bundle" },
        badge: { ar: "وفر 20%", en: "Save 20%" },
        image: "/products/seasonal-offers.jpg",
        discount: { type: "percentage", value: 20 },
        validFrom,
        validTo,
        active: true,
        sortOrder: 0,
        items: [
          { productId: kgProductId.toString(), quantity: 0.35, choices: [], note: "مشكّل" },
          { productId: pieceProductId.toString(), quantity: 1, choices: [{ groupIndex: 0, choiceIndexes: [1] }], note: "" },
        ],
      });

    expect(create1.status).toBe(201);
    // 0.35 * 200 = 70, 1 * (100 + 20) = 120 => regularTotal = 190, 20% off => 56 + 96 = 152
    expect(create1.body.offer).toMatchObject({
      status: "active",
      regularTotal: 190,
      discountAmount: 38,
      offerTotal: 152,
    });
    const offer1Id = create1.body.offer._id;

    // Owner creates a second offer
    const create2 = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "عرض العائلة", en: "Family Offer" },
        discount: { type: "fixed", value: 30 },
        items: [{ productId: kgProductId.toString(), quantity: 1, choices: [], note: "" }],
        sortOrder: 1,
      });
    expect(create2.status).toBe(201);
    const offer2Id = create2.body.offer._id;

    // Reorder: put offer2 first
    const reorderRes = await request(app)
      .patch("/api/dashboard/offers/reorder")
      .set("Cookie", editorACookie)
      .send({ orderedIds: [offer2Id, offer1Id] });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.offers.map((o: any) => o._id)).toEqual([offer2Id, offer1Id]);

    // Edit offer1 title and discount
    const editRes = await request(app)
      .patch(`/api/dashboard/offers/${offer1Id}`)
      .set("Cookie", ownerACookie)
      .send({ title: { ar: "عرض السعادة المحدّث", en: "Updated Offer" }, discount: { type: "percentage", value: 10 } });
    expect(editRes.status).toBe(200);
    expect(editRes.body.offer.offerTotal).toBe(171);

    // Disable offer1
    const disableRes = await request(app)
      .patch(`/api/dashboard/offers/${offer1Id}/status`)
      .set("Cookie", editorACookie)
      .send({ active: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.offer.status).toBe("disabled");

    // Delete offer2
    const delRes = await request(app)
      .delete(`/api/dashboard/offers/${offer2Id}`)
      .set("Cookie", ownerACookie);
    expect(delRes.status).toBe(204);

    expect(auditLogs.map((a) => `${a.entity}:${a.action}`)).toEqual(
      expect.arrayContaining([
        "offer:create",
        "offer:update",
        "offer:disable",
        "offer:delete",
      ]),
    );
  });

  it("validates tenant ownership, schedule bounds, option choices, and rejects foreign products or offers", async () => {
    // Reject foreign tenant productId
    const foreignProdRes = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "عرض غير صالح", en: "Bad" },
        items: [{ productId: foreignProductId.toString(), quantity: 1, choices: [], note: "" }],
      });
    expect(foreignProdRes.status).toBe(400);
    expect(JSON.stringify(foreignProdRes.body)).not.toContain("Foreign Product");

    // Reject missing required option choice on piece product
    const missingChoice = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "بدون حجم", en: "No size" },
        items: [{ productId: pieceProductId.toString(), quantity: 1, choices: [], note: "" }],
      });
    expect(missingChoice.status).toBe(400);

    // Reject invalid schedule validFrom > validTo
    const futureFrom = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const futureTo = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const badSchedule = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "توقيت خاطئ", en: "Bad dates" },
        validFrom: futureFrom,
        validTo: futureTo,
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });
    expect(badSchedule.status).toBe(400);

    // Reject start date in the past when creating a new offer
    const pastStartRes = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "بداية في الماضي", en: "Past start" },
        validFrom: new Date(Date.now() - 3600_000).toISOString(),
        validTo: new Date(Date.now() + 3600_000).toISOString(),
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });
    expect(pastStartRes.status).toBe(400);
    expect(pastStartRes.body.message).toMatch(/validFrom.*past/i);

    // Reject end date in the past when creating a new offer
    const pastEndRes = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "نهاية في الماضي", en: "Past end" },
        validTo: new Date(Date.now() - 3600_000).toISOString(),
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });
    expect(pastEndRes.status).toBe(400);
    expect(pastEndRes.body.message).toMatch(/validTo.*past/i);

    // Reject >2 decimal kilo quantity
    const badKilo = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "وزن خاطئ", en: "Bad weight" },
        items: [{ productId: kgProductId.toString(), quantity: 0.125, choices: [], note: "" }],
      });
    expect(badKilo.status).toBe(400);

    // Foreign tenant offer cannot be edited or deleted
    const foreignOfferId = new mongoose.Types.ObjectId();
    offersStore.push({
      _id: foreignOfferId,
      tenantId: tenantBId,
      title: { ar: "عرض آخر", en: "Other" },
      items: [],
      active: true,
    });
    expect(
      (await request(app).patch(`/api/dashboard/offers/${foreignOfferId}/status`).set("Cookie", ownerACookie).send({ active: false })).status,
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/dashboard/offers/${foreignOfferId}`).set("Cookie", ownerACookie)).status,
    ).toBe(404);
  });

  it("returns only currently active offers with available items on public menu and applies server-side discount at checkout", async () => {
    const now = Date.now();
    const activeOfferId = new mongoose.Types.ObjectId();
    const expiredOfferId = new mongoose.Types.ObjectId();
    const scheduledOfferId = new mongoose.Types.ObjectId();
    const disabledOfferId = new mongoose.Types.ObjectId();
    const unavailableOfferId = new mongoose.Types.ObjectId();

    offersStore.push(
      {
        _id: activeOfferId,
        tenantId: tenantAId,
        title: { ar: "بوكس الصباح", en: "Morning Box" },
        description: { ar: "خصم 25 جنيه", en: "25 EGP off" },
        badge: { ar: "وفر 25 ج.م", en: "Save 25 EGP" },
        image: "/products/seasonal-offers.jpg",
        discount: { type: "fixed", value: 25 },
        validFrom: new Date(now - 3600_000),
        validTo: new Date(now + 3600_000),
        active: true,
        sortOrder: 0,
        items: [
          { productId: kgProductId, quantity: 0.5, choices: [], note: "مشكّل" },
          { productId: pieceProductId, quantity: 1, choices: [{ groupIndex: 0, choiceIndexes: [0] }], note: "" },
        ],
      },
      {
        _id: expiredOfferId,
        tenantId: tenantAId,
        title: { ar: "منتهي", en: "Expired" },
        discount: { type: "percentage", value: 10 },
        validFrom: new Date(now - 7200_000),
        validTo: new Date(now - 3600_000),
        active: true,
        sortOrder: 1,
        items: [{ productId: kgProductId, quantity: 0.5, choices: [], note: "" }],
      },
      {
        _id: scheduledOfferId,
        tenantId: tenantAId,
        title: { ar: "قادم", en: "Scheduled" },
        discount: { type: "percentage", value: 10 },
        validFrom: new Date(now + 3600_000),
        validTo: new Date(now + 7200_000),
        active: true,
        sortOrder: 2,
        items: [{ productId: kgProductId, quantity: 0.5, choices: [], note: "" }],
      },
      {
        _id: disabledOfferId,
        tenantId: tenantAId,
        title: { ar: "معطل", en: "Disabled" },
        discount: { type: "percentage", value: 10 },
        active: false,
        sortOrder: 3,
        items: [{ productId: kgProductId, quantity: 0.5, choices: [], note: "" }],
      },
      {
        _id: unavailableOfferId,
        tenantId: tenantAId,
        title: { ar: "صنف ناقص", en: "Unavailable" },
        discount: { type: "percentage", value: 10 },
        active: true,
        sortOrder: 4,
        items: [{ productId: unavailableProductId, quantity: 1, choices: [], note: "" }],
      },
    );

    const menuRes = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.offers).toHaveLength(1);
    expect(menuRes.body.offers[0]).toMatchObject({
      _id: activeOfferId.toString(),
      regularTotal: 200, // 0.5 * 200 (100) + 1 * 100 (100)
      discountAmount: 25,
      offerTotal: 175,
    });

    const offersEndpointRes = await request(app).get("/api/public/waleed-eltantawy/offers");
    expect(offersEndpointRes.status).toBe(200);
    expect(offersEndpointRes.body.offers).toHaveLength(1);

    // Checkout with active offer bundle applies server-side fixed discount (100 + 100 - 25 = 175)
    const checkoutRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-offer-checkout",
        locale: "ar",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 0.5,
            choices: [],
            note: "مشكّل",
            offerId: activeOfferId.toString(),
          },
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [{ groupIndex: 0, choiceIndexes: [0] }],
            note: "",
            offerId: activeOfferId.toString(),
          },
        ],
      });

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.total).toBe(175);
    expect(ordersStore[0].items[0].lineTotal + ordersStore[0].items[1].lineTotal).toBe(175);
    expect(ordersStore[0].items[0].discountAmount + ordersStore[0].items[1].discountAmount).toBe(25);
    const offerWhatsappMsg = new URL(checkoutRes.body.whatsappUrl).searchParams.get("text") ?? "";
    expect(offerWhatsappMsg).toContain("1️⃣ 🎁 *عرض: بوكس الصباح*");
    expect(offerWhatsappMsg).toContain("🏷️ سعر العرض: *175 ج.م* (بدلًا من 200 ج.م)");
    expect(offerWhatsappMsg).toContain("📦 محتويات العرض:");
    expect(offerWhatsappMsg).toContain("▫️ بقلاوة مشكلة (0.5 كجم)");
    expect(offerWhatsappMsg).toContain("▫️ كنافة مانجو (1 قطعة)");
    expect(offerWhatsappMsg).not.toContain("2️⃣");

    // Checkout with 3x scaled offer bundle quantities (3 * 0.5kg = 1.5kg, 3 * 1pc = 3pc, 3 * 25 = 75 off => 525)
    const tripleCheckoutRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-offer-triple",
        locale: "ar",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 1.5,
            choices: [],
            note: "مشكّل",
            offerId: activeOfferId.toString(),
          },
          {
            productId: pieceProductId.toString(),
            quantity: 3,
            choices: [{ groupIndex: 0, choiceIndexes: [0] }],
            note: "",
            offerId: activeOfferId.toString(),
          },
        ],
      });
    expect(tripleCheckoutRes.status).toBe(201);
    expect(tripleCheckoutRes.body.total).toBe(525);
    const tripleWhatsappMsg = new URL(tripleCheckoutRes.body.whatsappUrl).searchParams.get("text") ?? "";
    expect(tripleWhatsappMsg).toContain("1️⃣ 🎁 *عرض: بوكس الصباح (× 3)*");
    expect(tripleWhatsappMsg).toContain("🏷️ سعر العرض: *525 ج.م* (بدلًا من 600 ج.م)");

    // Mismatched bundle ratios (3x first item, 2x second item) rejected
    const mismatchedRatioRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-offer-mismatch-ratio",
        locale: "ar",
        items: [
          { productId: kgProductId.toString(), quantity: 1.5, choices: [], note: "", offerId: activeOfferId.toString() },
          { productId: pieceProductId.toString(), quantity: 2, choices: [{ groupIndex: 0, choiceIndexes: [0] }], note: "", offerId: activeOfferId.toString() },
        ],
      });
    expect(mismatchedRatioRes.status).toBe(400);

    // Checkout with expired offer rejected
    const expiredCheckout = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-expired-offer",
        locale: "ar",
        items: [
          { productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "", offerId: expiredOfferId.toString() },
        ],
      });
    expect(expiredCheckout.status).toBe(400);

    // Checkout with incomplete bundle (missing second item) rejected
    const incompleteBundle = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-incomplete-bundle",
        locale: "ar",
        items: [
          { productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "", offerId: activeOfferId.toString() },
        ],
      });
    expect(incompleteBundle.status).toBe(400);
  });

  it("hides an existing offer from public menu and marks it unavailable_items when a product gains a required option, changes unit, or narrows multi to single", async () => {
    const offerId = new mongoose.Types.ObjectId();
    offersStore.push({
      _id: offerId,
      tenantId: tenantAId,
      title: { ar: "عرض البقلاوة", en: "Baklava Offer" },
      description: { ar: "نصف كيلو بقلاوة", en: "0.5 kg Baklava" },
      discount: { type: "percentage", value: 10 },
      active: true,
      sortOrder: 0,
      items: [{ productId: kgProductId, quantity: 0.5, choices: [], note: "" }],
    });

    // Initially visible on public menu
    const beforeMenu = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(beforeMenu.status).toBe(200);
    expect(beforeMenu.body.offers).toHaveLength(1);

    // 1. Product gains a new required option group
    productsStore[0].variantGroups = [
      {
        name: { ar: "النوع", en: "Type" },
        type: "single",
        required: true,
        choices: [{ name: { ar: "فستق", en: "Pistachio" }, priceDelta: 30 }],
      },
    ];

    const menuAfterReq = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(menuAfterReq.status).toBe(200);
    expect(menuAfterReq.body.offers).toHaveLength(0);

    const offersAfterReq = await request(app).get("/api/public/waleed-eltantawy/offers");
    expect(offersAfterReq.status).toBe(200);
    expect(offersAfterReq.body.offers).toHaveLength(0);

    const dashAfterReq = await request(app)
      .get("/api/dashboard/offers")
      .set("Cookie", ownerACookie);
    expect(dashAfterReq.status).toBe(200);
    expect(dashAfterReq.body.offers[0].status).toBe("unavailable_items");
    expect(dashAfterReq.body.offers[0].items[0].available).toBe(false);

    // Checkout also rejects the stale offer
    const checkoutAfterReq = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-stale-required-opt",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "", offerId: offerId.toString() }],
      });
    expect(checkoutAfterReq.status).toBe(400);

    // 2. Restore optional groups, but switch product salesUnit from kg to piece (invalidating 0.5 quantity)
    productsStore[0].variantGroups = [];
    productsStore[0].salesUnit = "piece";

    const menuAfterUnit = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(menuAfterUnit.body.offers).toHaveLength(0);

    const dashAfterUnit = await request(app)
      .get("/api/dashboard/offers")
      .set("Cookie", ownerACookie);
    expect(dashAfterUnit.body.offers[0].status).toBe("unavailable_items");

    // 3. Restore kg unit, add a group that narrowed from multi to single while offer holds 2 choices
    productsStore[0].salesUnit = "kg";
    productsStore[0].variantGroups = [
      {
        name: { ar: "إضافة", en: "Extra" },
        type: "single",
        required: false,
        choices: [
          { name: { ar: "عسل", en: "Honey" }, priceDelta: 5 },
          { name: { ar: "مكسرات", en: "Nuts" }, priceDelta: 10 },
        ],
      },
    ];
    offersStore[0].items[0].choices = [{ groupIndex: 0, choiceIndexes: [0, 1] }];

    const menuAfterSingle = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(menuAfterSingle.body.offers).toHaveLength(0);
  });

  it("supports standalone custom-priced offers with no linked products through dashboard, public menu, and checkout", async () => {
    const created = await request(app)
      .post("/api/dashboard/offers")
      .set("Cookie", ownerACookie)
      .send({
        title: { ar: "بوكس رمضان الخاص", en: "Ramadan Special Box" },
        description: { ar: "صينية كنافة + علبة قطايف + تمر", en: "Kunafa tray + Qatayef + Dates" },
        badge: { ar: "عرض حصري", en: "Exclusive" },
        customPrice: 350,
        originalPrice: 420,
        items: [],
      });

    expect(created.status).toBe(201);
    expect(created.body.offer.status).toBe("active");
    expect(created.body.offer.customPrice).toBe(350);
    expect(created.body.offer.originalPrice).toBe(420);
    expect(created.body.offer.regularTotal).toBe(420);
    expect(created.body.offer.discountAmount).toBe(70);
    expect(created.body.offer.offerTotal).toBe(350);
    expect(created.body.offer.items).toEqual([]);

    const offerId = created.body.offer._id;

    const pubOffers = await request(app).get("/api/public/waleed-eltantawy/offers");
    expect(pubOffers.status).toBe(200);
    expect(pubOffers.body.offers).toHaveLength(1);
    expect(pubOffers.body.offers[0].offerTotal).toBe(350);

    const checkout = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-standalone-offer-1",
        locale: "ar",
        items: [
          { productId: offerId, quantity: 2, choices: [], note: "توصيل سريع", offerId },
        ],
      });

    expect(checkout.status).toBe(201);
    expect(checkout.body.total).toBe(700);
    expect(ordersStore).toHaveLength(1);
    expect(ordersStore[0].items[0].name.ar).toBe("بوكس رمضان الخاص");
    expect(ordersStore[0].items[0].lineTotal).toBe(700);
    expect(ordersStore[0].items[0].discountAmount).toBe(140);
  });

  it("auto-activates a disabled offer when its schedule dates are updated so it becomes scheduled automatically", async () => {
    const disabledId = new mongoose.Types.ObjectId();
    offersStore.push({
      _id: disabledId,
      tenantId: tenantAId,
      title: { ar: "عرض المساء", en: "Evening Offer" },
      description: { ar: "", en: "" },
      badge: { ar: "", en: "" },
      image: "",
      discount: { type: "percentage", value: 15 },
      active: false,
      sortOrder: 0,
      validFrom: null,
      validTo: null,
      items: [{ productId: kgProductId, quantity: 0.5, choices: [], note: "" }],
    });

    const futureStart = new Date(Date.now() + 2 * 3600_000).toISOString();
    const futureEnd = new Date(Date.now() + 6 * 3600_000).toISOString();

    const patchRes = await request(app)
      .patch(`/api/dashboard/offers/${disabledId.toString()}`)
      .set("Cookie", ownerACookie)
      .send({ validFrom: futureStart, validTo: futureEnd });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.offer.active).toBe(true);
    expect(patchRes.body.offer.status).toBe("scheduled");
  });
});
