import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import { AuditLog, Branding, Offer, Order, Product, Tenant, User } from "../src/models.ts";

const makeQuery = <T>(value: T) => ({
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(value),
  then: (resolve: (v: T) => void, reject?: (e: any) => void) =>
    Promise.resolve(value).then(resolve, reject),
});

describe("Optimistic concurrency control (409 Conflict on stale edits)", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  const offerId = new mongoose.Types.ObjectId();
  const orderId = new mongoose.Types.ObjectId();
  const t1 = new Date("2026-12-21T01:00:00.000Z");
  const t2 = new Date("2026-12-21T01:05:00.000Z");

  let cookie: string;
  let productDoc: Record<string, any>;
  let brandingDoc: Record<string, any>;
  let offerDoc: Record<string, any>;
  let orderDoc: Record<string, any>;

  beforeEach(() => {
    cookie = `menu_session=${jwt.sign({ sub: userId.toString(), tv: 0 }, env.jwtSecret)}`;
    productDoc = {
      _id: productId,
      tenantId,
      categoryId: new mongoose.Types.ObjectId(),
      name: { ar: "بقلاوة", en: "Baklava" },
      basePrice: 120,
      available: true,
      deletedAt: null,
      updatedAt: t1,
    };
    brandingDoc = {
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      businessName: { ar: "حلواني وليد", en: "Waleed" },
      primaryColor: "#186462",
      updatedAt: t1,
    };
    offerDoc = {
      _id: offerId,
      tenantId,
      title: { ar: "عرض خاص", en: "Special Offer" },
      description: { ar: "", en: "" },
      badge: { ar: "", en: "" },
      image: "",
      discount: { type: "none", value: 0 },
      customPrice: 100,
      originalPrice: 150,
      items: [],
      active: true,
      sortOrder: 0,
      updatedAt: t1,
    };
    orderDoc = {
      _id: orderId,
      tenantId,
      reference: "ORD-20261221-0001",
      status: "whatsapp_opened",
      total: 120,
      items: [],
      createdAt: t1,
      updatedAt: t1,
    };

    vi.spyOn(User, "findById").mockImplementation((() =>
      makeQuery({
        _id: userId,
        tenantId,
        name: "Owner",
        email: "owner@test.local",
        role: "owner",
        active: true,
        mustChangePassword: false,
        tokenVersion: 0,
      })) as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);
    vi.spyOn(Tenant, "findById").mockImplementation((() => makeQuery({ _id: tenantId, updatedAt: t1 })) as any);

    vi.spyOn(Product, "findOne").mockImplementation((() => makeQuery({ ...productDoc })) as any);
    vi.spyOn(Product, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      if (filter.updatedAt && new Date(filter.updatedAt).getTime() !== new Date(productDoc.updatedAt).getTime()) {
        return makeQuery(null);
      }
      productDoc = { ...productDoc, ...(update.$set ?? {}), updatedAt: t2 };
      return makeQuery({ ...productDoc });
    }) as any);

    vi.spyOn(Branding, "findOne").mockImplementation((() => makeQuery({ ...brandingDoc })) as any);
    vi.spyOn(Branding, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      if (filter.updatedAt && new Date(filter.updatedAt).getTime() !== new Date(brandingDoc.updatedAt).getTime()) {
        return makeQuery(null);
      }
      brandingDoc = { ...brandingDoc, ...(update.$set ?? {}), updatedAt: t2 };
      return makeQuery({ ...brandingDoc });
    }) as any);

    vi.spyOn(Offer, "findOne").mockImplementation((() => makeQuery({ ...offerDoc })) as any);
    vi.spyOn(Offer, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      if (filter.updatedAt && new Date(filter.updatedAt).getTime() !== new Date(offerDoc.updatedAt).getTime()) {
        return makeQuery(null);
      }
      offerDoc = { ...offerDoc, ...(update.$set ?? {}), updatedAt: t2 };
      return makeQuery({ ...offerDoc });
    }) as any);

    vi.spyOn(Order, "findOne").mockImplementation((() => makeQuery({ ...orderDoc })) as any);
    vi.spyOn(Order, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      if (filter.updatedAt && new Date(filter.updatedAt).getTime() !== new Date(orderDoc.updatedAt).getTime()) {
        return makeQuery(null);
      }
      orderDoc = { ...orderDoc, ...(update.$set ?? {}), updatedAt: t2 };
      return makeQuery({ ...orderDoc });
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects stale product edit with 409 Conflict after another employee updates it first", async () => {
    const firstSave = await request(app)
      .patch(`/api/dashboard/products/${productId.toString()}`)
      .set("Cookie", cookie)
      .send({ basePrice: 150, expectedUpdatedAt: t1.toISOString() });
    expect(firstSave.status).toBe(200);
    expect(firstSave.body.basePrice).toBe(150);

    const staleSave = await request(app)
      .patch(`/api/dashboard/products/${productId.toString()}`)
      .set("Cookie", cookie)
      .send({ basePrice: 110, expectedUpdatedAt: t1.toISOString() });
    expect(staleSave.status).toBe(409);
    expect(staleSave.body.code).toBe("CONFLICT_STALE_UPDATE");
    expect(productDoc.basePrice).toBe(150);
  });

  it("rejects stale branding edit with 409 Conflict", async () => {
    const first = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", cookie)
      .send({ primaryColor: "#112233", expectedUpdatedAt: t1.toISOString() });
    expect(first.status).toBe(200);

    const stale = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", cookie)
      .send({ primaryColor: "#445566", expectedUpdatedAt: t1.toISOString() });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("CONFLICT_STALE_UPDATE");
  });

  it("rejects stale offer update and stale order status update with 409 Conflict", async () => {
    const offerOk = await request(app)
      .patch(`/api/dashboard/offers/${offerId.toString()}`)
      .set("Cookie", cookie)
      .send({ customPrice: 90, expectedUpdatedAt: t1.toISOString() });
    expect(offerOk.status).toBe(200);

    const offerStale = await request(app)
      .patch(`/api/dashboard/offers/${offerId.toString()}`)
      .set("Cookie", cookie)
      .send({ customPrice: 80, expectedUpdatedAt: t1.toISOString() });
    expect(offerStale.status).toBe(409);
    expect(offerStale.body.code).toBe("CONFLICT_STALE_UPDATE");

    const orderOk = await request(app)
      .patch(`/api/dashboard/orders/${orderId.toString()}/status`)
      .set("Cookie", cookie)
      .send({ status: "confirmed", expectedUpdatedAt: t1.toISOString() });
    expect(orderOk.status).toBe(200);

    const orderStale = await request(app)
      .patch(`/api/dashboard/orders/${orderId.toString()}/status`)
      .set("Cookie", cookie)
      .send({ status: "cancelled", expectedUpdatedAt: t1.toISOString() });
    expect(orderStale.status).toBe(409);
    expect(orderStale.body.code).toBe("CONFLICT_STALE_UPDATE");
    expect(orderDoc.status).toBe("confirmed");
  });
});
