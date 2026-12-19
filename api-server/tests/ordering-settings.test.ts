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
  Product,
  Tenant,
  User,
} from "../src/models.ts";

const makeQuery = <T>(value: T) => ({
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(value),
});

describe("Task 1: product salesUnit and WhatsApp ordering settings", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();
  const editorId = new mongoose.Types.ObjectId();

  let tenantDoc: Record<string, any>;
  let ownerCookie: string;
  let editorCookie: string;

  beforeEach(() => {
    tenantDoc = {
      _id: tenantId,
      name: { ar: "حلواني وليد", en: "Waleed Patisserie" },
      slug: "waleed-eltantawy",
      status: "active",
      currency: "EGP",
      orderingWhatsapp: "201280001553",
    };

    const ownerUser = {
      _id: ownerId,
      tenantId,
      name: "Owner User",
      email: "owner@example.com",
      role: "owner",
    };
    const editorUser = {
      _id: editorId,
      tenantId,
      name: "Editor User",
      email: "editor@example.com",
      role: "editor",
    };

    ownerCookie = `menu_session=${jwt.sign({ sub: ownerId.toString() }, env.jwtSecret)}`;
    editorCookie = `menu_session=${jwt.sign({ sub: editorId.toString() }, env.jwtSecret)}`;

    vi.spyOn(User, "findById").mockImplementation(((id: string) => {
      if (id === ownerId.toString()) return makeQuery(ownerUser) as any;
      if (id === editorId.toString()) return makeQuery(editorUser) as any;
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(Tenant, "findOne").mockImplementation(((query: Record<string, any>) => {
      if (query.slug === tenantDoc.slug && query.status === "active") {
        return makeQuery({ ...tenantDoc }) as any;
      }
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(Tenant, "findById").mockImplementation(((id: any) => {
      if (String(id) === tenantId.toString()) {
        return makeQuery({ ...tenantDoc }) as any;
      }
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(Tenant, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      if (String(filter._id) !== tenantId.toString()) return makeQuery(null) as any;
      const setPayload = update.$set ?? {};
      tenantDoc = { ...tenantDoc, ...setPayload };
      return makeQuery({ ...tenantDoc }) as any;
    }) as any);

    vi.spyOn(Branding, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Category, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(Location, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(MenuPublication, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Offer, "find").mockReturnValue(makeQuery([]) as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults Product.salesUnit to 'piece', allows 'kg', and rejects invalid units", () => {
    const defaultProduct = new Product({
      tenantId,
      categoryId,
      name: { ar: "بسبوسة", en: "Basbousa" },
      basePrice: 120,
    }) as any;
    expect(defaultProduct.salesUnit).toBe("piece");
    expect(defaultProduct.validateSync()).toBeUndefined();

    const kgProduct = new Product({
      tenantId,
      categoryId,
      name: { ar: "بقلاوة", en: "Baklava" },
      basePrice: 280,
      salesUnit: "kg",
    }) as any;
    expect(kgProduct.salesUnit).toBe("kg");
    expect(kgProduct.validateSync()).toBeUndefined();

    const invalidProduct = new Product({
      tenantId,
      categoryId,
      name: { ar: "صنف", en: "Item" },
      basePrice: 50,
      salesUnit: "box",
    }) as any;
    expect(invalidProduct.validateSync()).toBeDefined();
  });

  it("exposes tenant.orderingWhatsapp and products[].salesUnit in public menu with 'piece' fallback for legacy products", async () => {
    const legacyProduct = {
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      categoryId,
      name: { ar: "كرواسون", en: "Croissant" },
      basePrice: 45,
      available: true,
    };
    const kgProduct = {
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      categoryId,
      name: { ar: "بقلاوة مشكلة", en: "Mixed Baklava" },
      basePrice: 240,
      salesUnit: "kg",
      available: true,
    };

    vi.spyOn(Product, "find").mockReturnValue(makeQuery([legacyProduct, kgProduct]) as any);

    const response = await request(app).get("/api/public/waleed-eltantawy/menu");

    expect(response.status).toBe(200);
    expect(response.body.tenant.orderingWhatsapp).toBe("201280001553");
    expect(response.body.products).toHaveLength(2);
    expect(response.body.products[0].salesUnit).toBe("piece");
    expect(response.body.products[1].salesUnit).toBe("kg");
  });

  it("returns empty string orderingWhatsapp in public menu when not yet configured", async () => {
    delete tenantDoc.orderingWhatsapp;
    vi.spyOn(Product, "find").mockReturnValue(makeQuery([]) as any);

    const response = await request(app).get("/api/public/waleed-eltantawy/menu");

    expect(response.status).toBe(200);
    expect(response.body.tenant.orderingWhatsapp).toBe("");
  });

  it("allows owner and editor to read ordering settings, and rejects unauthenticated requests", async () => {
    const unauth = await request(app).get("/api/dashboard/ordering-settings");
    expect(unauth.status).toBe(401);

    const defaultWorkingHours = {
      enabled: false,
      timezone: "Africa/Cairo",
      openTime: "09:00",
      closeTime: "23:00",
      days: [0, 1, 2, 3, 4, 5, 6],
      bannerTitle: { ar: "", en: "" },
      bannerMessage: { ar: "", en: "" },
      cartMessage: { ar: "", en: "" },
    };
    const defaultDeliverySettings = {
      feeMode: "by_area",
      fixedFee: 0,
      note: { ar: "", en: "" },
    };

    const ownerRes = await request(app)
      .get("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body).toEqual({
      orderingWhatsapp: "201280001553",
      socialLinks: { facebook: "", instagram: "", tiktok: "", whatsapp: "" },
      workingHours: defaultWorkingHours,
      deliverySettings: defaultDeliverySettings,
    });

    const editorRes = await request(app)
      .get("/api/dashboard/ordering-settings")
      .set("Cookie", editorCookie);
    expect(editorRes.status).toBe(200);
    expect(editorRes.body).toEqual({
      orderingWhatsapp: "201280001553",
      socialLinks: { facebook: "", instagram: "", tiktok: "", whatsapp: "" },
      workingHours: defaultWorkingHours,
      deliverySettings: defaultDeliverySettings,
    });
  });

  it("allows owner to update orderingWhatsapp after stripping optional '+' and spaces", async () => {
    const response = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({ orderingWhatsapp: "+20 100 123 4567" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      orderingWhatsapp: "201001234567",
      socialLinks: { facebook: "", instagram: "", tiktok: "", whatsapp: "" },
      workingHours: {
        enabled: false,
        timezone: "Africa/Cairo",
        openTime: "09:00",
        closeTime: "23:00",
        days: [0, 1, 2, 3, 4, 5, 6],
        bannerTitle: { ar: "", en: "" },
        bannerMessage: { ar: "", en: "" },
        cartMessage: { ar: "", en: "" },
      },
      deliverySettings: {
        feeMode: "by_area",
        fixedFee: 0,
        note: { ar: "", en: "" },
      },
    });
    expect(tenantDoc.orderingWhatsapp).toBe("201001234567");
    expect(Tenant.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: tenantId },
      { $set: { orderingWhatsapp: "201001234567" } },
      { new: true, runValidators: true },
    );
  });

  it("allows owner to update socialLinks, rejects unsafe URLs, and exposes them in public menu", async () => {
    const updateRes = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({
        socialLinks: {
          facebook: "https://facebook.com/waleedsweets",
          instagram: "https://instagram.com/waleedsweets",
          tiktok: "https://tiktok.com/@waleedsweets",
          whatsapp: "+20 128 000 1553",
        },
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.socialLinks).toEqual({
      facebook: "https://facebook.com/waleedsweets",
      instagram: "https://instagram.com/waleedsweets",
      tiktok: "https://tiktok.com/@waleedsweets",
      whatsapp: "https://wa.me/201280001553",
    });

    // Reject javascript: URL
    const unsafeRes = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({ socialLinks: { facebook: "javascript:alert(1)" } });
    expect(unsafeRes.status).toBe(400);

    // Public menu exposes normalized socialLinks
    vi.spyOn(Product, "find").mockReturnValue(makeQuery([]) as any);
    const menuRes = await request(app).get("/api/public/waleed-eltantawy/menu");
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.tenant.socialLinks).toEqual({
      facebook: "https://facebook.com/waleedsweets",
      instagram: "https://instagram.com/waleedsweets",
      tiktok: "https://tiktok.com/@waleedsweets",
      whatsapp: "https://wa.me/201280001553",
    });
  });

  it("forbids editor from updating ordering settings with 403", async () => {
    const response = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", editorCookie)
      .send({ orderingWhatsapp: "+201001234567" });

    expect(response.status).toBe(403);
    expect(response.body.message).toBeTruthy();
    expect(Tenant.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each([
    "",
    "   ",
    "01001234567",
    "+01001234567",
    "1234567",
    "1234567890123456",
    "++201001234567",
    "+20-100-123-4567",
    "abc12345678",
  ])("rejects invalid orderingWhatsapp value %j with 400", async (invalidNumber) => {
    const response = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({ orderingWhatsapp: invalidNumber });

    expect(response.status).toBe(400);
    expect(response.body.message).toBeTruthy();
    expect(Tenant.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("rejects arbitrary tenant fields on PATCH /api/dashboard/ordering-settings", async () => {
    const response = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({ orderingWhatsapp: "+201001234567", slug: "hijacked", status: "suspended" });

    expect(response.status).toBe(400);
    expect(Tenant.findOneAndUpdate).not.toHaveBeenCalled();
    expect(tenantDoc.slug).toBe("waleed-eltantawy");
  });

  it("allows reading and updating delivery timing via /dashboard/working-hours for locations editors and owners", async () => {
    const getRes = await request(app)
      .get("/api/dashboard/working-hours")
      .set("Cookie", editorCookie);
    expect(getRes.status).toBe(200);
    expect(getRes.body.workingHours.openTime).toBe("09:00");

    const patchRes = await request(app)
      .patch("/api/dashboard/working-hours")
      .set("Cookie", editorCookie)
      .send({
        workingHours: {
          enabled: true,
          timezone: "Africa/Cairo",
          openTime: "10:00",
          closeTime: "23:30",
          days: [0, 1, 2, 3, 4, 5, 6],
        },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.workingHours.enabled).toBe(true);
    expect(patchRes.body.workingHours.openTime).toBe("10:00");
    expect(patchRes.body.workingHours.closeTime).toBe("23:30");
  });
});
