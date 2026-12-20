import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import * as models from "../src/models.ts";
import { buildWhatsappMessage, buildWhatsappUrl } from "../src/order-pricing.ts";

const decodeWhatsappText = (whatsappUrl: string): string => new URL(whatsappUrl).searchParams.get("text") ?? "";

const makeQuery = <T>(value: T) => ({
  sort: vi.fn().mockImplementation((sortSpec: Record<string, number>) => {
    if (Array.isArray(value) && sortSpec?.createdAt === -1) {
      const sorted = [...value].sort(
        (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      return makeQuery(sorted);
    }
    return makeQuery(value);
  }),
  lean: vi.fn().mockResolvedValue(value),
});

describe("Task 2: checkout persistence and dashboard order administration", () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const ownerAId = new mongoose.Types.ObjectId();
  const editorAId = new mongoose.Types.ObjectId();

  const kgProductId = new mongoose.Types.ObjectId();
  const pieceProductId = new mongoose.Types.ObjectId();
  const unavailableProductId = new mongoose.Types.ObjectId();
  const foreignProductId = new mongoose.Types.ObjectId();

  let tenantADoc: Record<string, any>;
  let productsStore: Record<string, any>[];
  let ordersStore: Record<string, any>[];
  let auditLogs: Record<string, any>[];
  let ownerACookie: string;
  let editorACookie: string;

  beforeEach(() => {
    tenantADoc = {
      _id: tenantAId,
      name: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
      slug: "waleed-eltantawy",
      status: "active",
      currency: "EGP",
      orderingWhatsapp: "201280001553",
    };

    productsStore = [
      {
        _id: kgProductId,
        tenantId: tenantAId,
        categoryId,
        name: { ar: "حلويات شرقية مشكلة", en: "Mixed Oriental Sweets" },
        basePrice: 240,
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
              { name: { ar: "وسط", en: "Medium" }, priceDelta: 20 },
              { name: { ar: "كبير", en: "Large" }, priceDelta: 40 },
            ],
          },
        ],
        extraGroups: [
          {
            name: { ar: "إضافات", en: "Extras" },
            type: "multi",
            required: false,
            choices: [
              { name: { ar: "صوص شوكولاتة", en: "Chocolate sauce" }, priceDelta: 10 },
              { name: { ar: "مكسرات", en: "Nuts" }, priceDelta: 15 },
            ],
          },
        ],
      },
      {
        _id: unavailableProductId,
        tenantId: tenantAId,
        categoryId,
        name: { ar: "أم علي", en: "Om Ali" },
        basePrice: 65,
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
        name: { ar: "صنف لمطعم آخر", en: "Other Tenant Product" },
        basePrice: 50,
        salesUnit: "piece",
        available: true,
        deletedAt: null,
        variantGroups: [],
        extraGroups: [],
      },
    ];

    ordersStore = [];
    auditLogs = [];

    const ownerUser = {
      _id: ownerAId,
      tenantId: tenantAId,
      name: "Owner A",
      email: "owner@a.test",
      role: "owner",
    };
    const editorUser = {
      _id: editorAId,
      tenantId: tenantAId,
      name: "Editor A",
      email: "editor@a.test",
      role: "editor",
    };

    ownerACookie = `menu_session=${jwt.sign({ sub: ownerAId.toString() }, env.jwtSecret)}`;
    editorACookie = `menu_session=${jwt.sign({ sub: editorAId.toString() }, env.jwtSecret)}`;

    vi.spyOn(models.User, "findById").mockImplementation(((id: string) => {
      if (id === ownerAId.toString()) return makeQuery(ownerUser) as any;
      if (id === editorAId.toString()) return makeQuery(editorUser) as any;
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(models.Tenant, "findOne").mockImplementation(((query: Record<string, any>) => {
      if (query.slug === tenantADoc.slug && query.status === "active") {
        return makeQuery({ ...tenantADoc }) as any;
      }
      return makeQuery(null) as any;
    }) as any);

    vi.spyOn(models.Product, "find").mockImplementation(((query: Record<string, any>) => {
      const requestedIds = (query._id?.$in ?? []).map((id: any) => String(id));
      const matched = productsStore.filter(
        (product) =>
          String(product.tenantId) === String(query.tenantId) &&
          product.deletedAt === null &&
          requestedIds.includes(String(product._id)),
      );
      return makeQuery(matched) as any;
    }) as any);

    vi.spyOn(models.AuditLog, "create").mockImplementation((async (entry: any) => {
      auditLogs.push(entry);
      return entry;
    }) as any);

    const OrderModel = (models as any).Order;
    if (OrderModel) {
      vi.spyOn(OrderModel, "findOne").mockImplementation(((filter: Record<string, any>) => {
        const found = ordersStore.find((order) => {
          if (filter.tenantId && String(order.tenantId) !== String(filter.tenantId)) return false;
          if (filter.attemptId && order.attemptId !== filter.attemptId) return false;
          if (filter._id && String(order._id) !== String(filter._id)) return false;
          return true;
        });
        return makeQuery(found ? { ...found } : null) as any;
      }) as any);

      vi.spyOn(OrderModel, "create").mockImplementation((async (doc: Record<string, any>) => {
        const duplicateAttempt = ordersStore.find(
          (order) =>
            String(order.tenantId) === String(doc.tenantId) && order.attemptId === doc.attemptId,
        );
        if (duplicateAttempt) {
          const err: any = new Error("Duplicate attemptId");
          err.code = 11000;
          err.keyPattern = { tenantId: 1, attemptId: 1 };
          throw err;
        }
        const created = {
          _id: new mongoose.Types.ObjectId(),
          status: "whatsapp_opened",
          createdAt: new Date(),
          updatedAt: new Date(),
          ...doc,
        };
        ordersStore.push(created);
        return created;
      }) as any);

      vi.spyOn(OrderModel, "find").mockImplementation(((filter: Record<string, any>) => {
        const matched = ordersStore.filter(
          (order) => String(order.tenantId) === String(filter.tenantId),
        );
        return makeQuery(matched) as any;
      }) as any);

      vi.spyOn(OrderModel, "findOneAndUpdate").mockImplementation(((
        filter: Record<string, any>,
        update: Record<string, any>,
      ) => {
        const index = ordersStore.findIndex(
          (order) =>
            String(order._id) === String(filter._id) &&
            String(order.tenantId) === String(filter.tenantId),
        );
        if (index === -1) return makeQuery(null) as any;
        ordersStore[index] = {
          ...ordersStore[index],
          ...(update.$set ?? {}),
          updatedAt: new Date(),
        };
        return makeQuery({ ...ordersStore[index] }) as any;
      }) as any);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defines Order model with unique tenantId+attemptId and tenantId+reference indexes", () => {
    const OrderModel = (models as any).Order;
    expect(OrderModel).toBeDefined();
    const indexes = OrderModel.schema.indexes();
    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.arrayContaining([
          { tenantId: 1, attemptId: 1 },
          expect.objectContaining({ unique: true }),
        ]),
        expect.arrayContaining([
          { tenantId: 1, reference: 1 },
          expect.objectContaining({ unique: true }),
        ]),
      ]),
    );
  });

  it("creates a half-kilo mixed order with note, snapshot, reference, and prefilled WhatsApp URL", async () => {
    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-half-kg",
        locale: "ar",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 0.5,
            choices: [],
            note: "نصف بسبوسة ونصف كنافة بالمكسرات",
          },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      orderId: expect.any(String),
      reference: expect.any(String),
      total: 120,
      whatsappUrl: expect.stringMatching(/^https:\/\/api\.whatsapp\.com\/send\?phone=201280001553&text=/),
    });

    const decodedMessage = decodeWhatsappText(response.body.whatsappUrl);
    expect(decodedMessage).toContain(response.body.reference);
    expect(decodedMessage).toContain("حلويات شرقية مشكلة");
    expect(decodedMessage).toContain("0.5");
    expect(decodedMessage).toContain("نصف بسبوسة ونصف كنافة بالمكسرات");
    expect(decodedMessage).toContain("120");

    expect(ordersStore).toHaveLength(1);
    expect(ordersStore[0].status).toBe("whatsapp_opened");
    expect(ordersStore[0].items[0]).toMatchObject({
      name: { ar: "حلويات شرقية مشكلة", en: "Mixed Oriental Sweets" },
      salesUnit: "kg",
      quantity: 0.5,
      unitPrice: 240,
      lineTotal: 120,
      note: "نصف بسبوسة ونصف كنافة بالمكسرات",
    });
  });

  it("supports quarter-kilo quantities and rounds line totals once to 2 decimals", async () => {
    productsStore[0].basePrice = 133.33;

    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-quarter-kg",
        locale: "en",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 0.25,
            choices: [],
            note: "Mixed pistachio and walnut",
          },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.total).toBe(33.33);
    expect(ordersStore[0].items[0].lineTotal).toBe(33.33);

    const decodedMessage = decodeWhatsappText(response.body.whatsappUrl);
    // WhatsApp message is always formatted in Arabic for staff even when customer browses in English
    expect(decodedMessage).toContain("✨ *حلواني وليد الطنطاوي* ✨");
    expect(decodedMessage).toContain("🛍️ *تفاصيل طلبك*");
    expect(decodedMessage).toContain("حلويات شرقية مشكلة");
    expect(decodedMessage).toContain("⚖️ الوزن: 0.25 كجم");
    expect(decodedMessage).toContain("Mixed pistachio and walnut");
    expect(decodedMessage).toContain("💰 *الإجمالي: 33.33 ج.م*");
  });

  it("prices piece items with size priceDelta applied per unit", async () => {
    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-piece-size",
        locale: "en",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 2,
            choices: [
              { groupIndex: 0, choiceIndexes: [1] },
              { groupIndex: 1, choiceIndexes: [0, 1] },
            ],
            note: "Extra cold",
          },
        ],
      });

    expect(response.status).toBe(201);
    // (100 base + 20 Medium) * 2 + (10 Chocolate + 15 Nuts independent) = 240 + 25 = 265
    expect(response.body.total).toBe(265);
    expect(ordersStore[0].items[0]).toMatchObject({
      salesUnit: "piece",
      quantity: 2,
      unitPrice: 120,
      lineTotal: 265,
      note: "Extra cold",
    });
    expect(ordersStore[0].items[0].choices).toHaveLength(3);
  });

  it("prices editable multi-choice extra quantities independently from product quantity and includes × N counts in snapshots and WhatsApp summary", async () => {
    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-extra-quantities",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 2,
            choices: [
              { groupIndex: 0, choiceIndexes: [1] },
              { groupIndex: 1, choiceIndexes: [0, 1], choiceQuantities: { "0": 3, "1": 2 } },
            ],
            note: "",
          },
        ],
      });

    expect(response.status).toBe(201);
    // (100 base + 20 Medium) * 2 + (10*3 Chocolate + 15*2 Nuts) = 240 + 60 = 300
    expect(response.body.total).toBe(300);
    expect(ordersStore[0].items[0].unitPrice).toBe(120);
    expect(ordersStore[0].items[0].lineTotal).toBe(300);
    expect(ordersStore[0].items[0].choices).toEqual([
      { groupName: { ar: "الحجم", en: "Size" }, choiceName: { ar: "وسط", en: "Medium" }, priceDelta: 20 },
      { groupName: { ar: "إضافات", en: "Extras" }, choiceName: { ar: "صوص شوكولاتة", en: "Chocolate sauce" }, priceDelta: 10, quantity: 3, kind: "extra" },
      { groupName: { ar: "إضافات", en: "Extras" }, choiceName: { ar: "مكسرات", en: "Nuts" }, priceDelta: 15, quantity: 2, kind: "extra" },
    ]);

    const decodedMessage = decodeWhatsappText(response.body.whatsappUrl);
    expect(decodedMessage).toContain("🔸 الحجم: وسط");
    expect(decodedMessage).toContain("➕ الإضافات:");
    expect(decodedMessage).toContain("▫️ صوص شوكولاتة × 3 (30 ج.م)");
    expect(decodedMessage).toContain("▫️ مكسرات × 2 (30 ج.م)");
    expect(decodedMessage).toContain("💵 إجمالي الصنف: *300 ج.م*");

    // Reject quantity > 1 on a single-select group
    const singleGroupQtyRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-single-qty-invalid",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [{ groupIndex: 0, choiceIndexes: [1], choiceQuantities: { "1": 2 } }],
            note: "",
          },
        ],
      });
    expect(singleGroupQtyRes.status).toBe(400);

    // Reject quantity for an unselected choice index
    const unselectedQtyRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-unselected-qty-invalid",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [
              { groupIndex: 0, choiceIndexes: [0] },
              { groupIndex: 1, choiceIndexes: [0], choiceQuantities: { "1": 2 } },
            ],
            note: "",
          },
        ],
      });
    expect(unselectedQtyRes.status).toBe(400);
  });

  it("applies fixed delivery fee for delivery only, persists orderNote, and formats the upgraded WhatsApp receipt", async () => {
    tenantADoc.deliverySettings = {
      feeMode: "fixed",
      fixedFee: 25,
      note: { ar: "", en: "" },
    };

    const deliveryRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-fixed-delivery-fee",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "delivery",
          name: "محمد نصر",
          phone: "01019267521",
          address: "المنزلة شارع الجيش",
        },
        orderNote: "تغليف هدية بدون رن الجرس",
      });

    expect(deliveryRes.status).toBe(201);
    // 120 items + 25 delivery = 145
    expect(deliveryRes.body.total).toBe(145);
    expect(ordersStore[0].deliveryFee).toBe(25);
    expect(ordersStore[0].orderNote).toBe("تغليف هدية بدون رن الجرس");

    const deliveryMsg = decodeWhatsappText(deliveryRes.body.whatsappUrl);
    expect(deliveryMsg).toContain("✨ *حلواني وليد الطنطاوي* ✨");
    expect(deliveryMsg).toContain("🧾 *حساب طلبك*");
    expect(deliveryMsg).toContain("🛵 رسوم التوصيل: 25 ج.م");
    expect(deliveryMsg).toContain("📍 العنوان:\nالمنزلة شارع الجيش");
    expect(deliveryMsg).toContain("📝 ملاحظات الطلب:\nتغليف هدية بدون رن الجرس");
    expect(deliveryMsg).toContain("💰 *الإجمالي: 145 ج.م*");
    expect(deliveryMsg).not.toContain("(غير شامل رسوم التوصيل)");

    // Pickup does not incur fixed delivery fee
    const pickupRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-pickup-no-fee",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "pickup",
          name: "محمد نصر",
          phone: "01019267521",
        },
      });

    expect(pickupRes.status).toBe(201);
    expect(pickupRes.body.total).toBe(120);
    const pickupMsg = decodeWhatsappText(pickupRes.body.whatsappUrl);
    expect(pickupMsg).toContain("📦 نوع الطلب: استلام من الفرع");
    expect(pickupMsg).toContain("🏪 التوصيل: استلام من الفرع (بدون رسوم توصيل)");
    expect(pickupMsg).not.toContain("📍 العنوان:");
    expect(pickupMsg).not.toContain("(غير شامل رسوم التوصيل)");
  });

  it("replays the stored order idempotently for the same tenant and attemptId", async () => {
    const payload = {
      attemptId: "attempt-idempotent-1",
      locale: "ar",
      items: [
        {
          productId: kgProductId.toString(),
          quantity: 1,
          choices: [],
          note: "",
        },
      ],
    };

    const first = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(ordersStore).toHaveLength(1);
  });

  it("ignores forged client prices and names and calculates solely from current DB products", async () => {
    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-forged-price",
        locale: "ar",
        total: 1,
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 2,
            choices: [{ groupIndex: 0, choiceIndexes: [2] }],
            note: "",
            basePrice: 1,
            unitPrice: 1,
            lineTotal: 2,
            name: { ar: "سعر مزيف", en: "Forged Name" },
          },
        ],
      });

    expect(response.status).toBe(201);
    // (100 + 40 Large) * 2 = 280
    expect(response.body.total).toBe(280);
    expect(ordersStore[0].items[0].name).toEqual({ ar: "كنافة مانجو", en: "Mango Kunafa" });
    expect(ordersStore[0].items[0].unitPrice).toBe(140);
    expect(ordersStore[0].items[0].lineTotal).toBe(280);
  });

  it("rejects foreign-tenant and unavailable products without creating an order", async () => {
    const foreignRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-foreign",
        locale: "ar",
        items: [{ productId: foreignProductId.toString(), quantity: 1, choices: [], note: "" }],
      });
    expect(foreignRes.status).toBe(400);
    expect(foreignRes.body.message).toBeTruthy();
    expect(JSON.stringify(foreignRes.body)).not.toContain("Other Tenant Product");

    const unavailableRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-unavailable",
        locale: "ar",
        items: [{ productId: unavailableProductId.toString(), quantity: 1, choices: [], note: "" }],
      });
    expect(unavailableRes.status).toBe(400);
    expect(unavailableRes.body.message).toBeTruthy();
    expect(ordersStore).toHaveLength(0);
  });

  it("rejects invalid quantities for piece and kg units", async () => {
    const cases = [
      { productId: pieceProductId.toString(), quantity: 0, choices: [{ groupIndex: 0, choiceIndexes: [0] }] },
      { productId: pieceProductId.toString(), quantity: -1, choices: [{ groupIndex: 0, choiceIndexes: [0] }] },
      { productId: pieceProductId.toString(), quantity: 0.5, choices: [{ groupIndex: 0, choiceIndexes: [0] }] },
      { productId: kgProductId.toString(), quantity: 0, choices: [] },
      { productId: kgProductId.toString(), quantity: -0.5, choices: [] },
      { productId: kgProductId.toString(), quantity: 0.001, choices: [] },
    ];

    for (const [idx, item] of cases.entries()) {
      const res = await request(app)
        .post("/api/public/waleed-eltantawy/orders")
        .send({
          attemptId: `attempt-invalid-qty-${idx}`,
          locale: "ar",
          items: [{ ...item, note: "" }],
        });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeTruthy();
    }
    expect(ordersStore).toHaveLength(0);
  });

  it("accepts tenth-kilo quantities and prices them by weight", async () => {
    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-decimal-kilos",
        locale: "en",
        items: [0.3, 1.1, 1.3].map((quantity) => ({ productId: kgProductId.toString(), quantity, choices: [], note: "" })),
      });
    expect(response.status).toBe(201);
    expect(ordersStore[0].items.map((item: any) => item.quantity)).toEqual([0.3, 1.1, 1.3]);
    expect(ordersStore[0].items.map((item: any) => item.lineTotal)).toEqual([72, 264, 312]);
  });

  it("enforces choice validation rules, duplicate selection denial, required groups, and body limits", async () => {
    // Missing required single group
    const missingRequired = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-missing-required",
        locale: "ar",
        items: [{ productId: pieceProductId.toString(), quantity: 1, choices: [], note: "" }],
      });
    expect(missingRequired.status).toBe(400);

    // Duplicate selection in multi group
    const duplicateChoice = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-dup-choice",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [
              { groupIndex: 0, choiceIndexes: [0] },
              { groupIndex: 1, choiceIndexes: [0, 0] },
            ],
            note: "",
          },
        ],
      });
    expect(duplicateChoice.status).toBe(400);

    // Multiple choices in a single-select group
    const multipleInSingle = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-multi-in-single",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [{ groupIndex: 0, choiceIndexes: [0, 1] }],
            note: "",
          },
        ],
      });
    expect(multipleInSingle.status).toBe(400);

    // Note > 500 chars
    const longNote = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-long-note",
        locale: "ar",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 0.5,
            choices: [],
            note: "a".repeat(501),
          },
        ],
      });
    expect(longNote.status).toBe(400);

    // > 30 lines
    const tooManyLines = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-too-many",
        locale: "ar",
        items: Array.from({ length: 31 }, () => ({
          productId: kgProductId.toString(),
          quantity: 0.5,
          choices: [],
          note: "",
        })),
      });
    expect(tooManyLines.status).toBe(400);
    expect(ordersStore).toHaveLength(0);
  });

  it("prevents checkout without creating an order when tenant WhatsApp number is missing", async () => {
    tenantADoc.orderingWhatsapp = "";

    const response = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-no-whatsapp",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toBeTruthy();
    expect(response.body.whatsappUrl).toBeUndefined();
    expect(ordersStore).toHaveLength(0);
  });

  it("lists tenant-scoped orders newest first and updates status with audit log while blocking content edits", async () => {
    const olderId = new mongoose.Types.ObjectId();
    const newerId = new mongoose.Types.ObjectId();
    const foreignOrderId = new mongoose.Types.ObjectId();

    ordersStore.push(
      {
        _id: olderId,
        tenantId: tenantAId,
        attemptId: "a1",
        reference: "ORD-OLDER",
        createdAt: new Date("2026-11-27T10:00:00Z"),
        status: "whatsapp_opened",
        total: 120,
        items: [],
      },
      {
        _id: newerId,
        tenantId: tenantAId,
        attemptId: "a2",
        reference: "ORD-NEWER",
        createdAt: new Date("2026-11-27T12:00:00Z"),
        status: "whatsapp_opened",
        total: 240,
        items: [],
      },
      {
        _id: foreignOrderId,
        tenantId: tenantBId,
        attemptId: "b1",
        reference: "ORD-FOREIGN",
        createdAt: new Date("2026-11-27T13:00:00Z"),
        status: "whatsapp_opened",
        total: 999,
        items: [],
      },
    );

    const listRes = await request(app)
      .get("/api/dashboard/orders")
      .set("Cookie", editorACookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.map((o: any) => o.reference)).toEqual(["ORD-NEWER", "ORD-OLDER"]);

    const patchRes = await request(app)
      .patch(`/api/dashboard/orders/${newerId.toString()}/status`)
      .set("Cookie", editorACookie)
      .send({ status: "confirmed" });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe("confirmed");
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      tenantId: tenantAId,
      userId: editorAId,
      action: "status_change",
      entity: "order",
      entityId: newerId,
      before: { status: "whatsapp_opened" },
      after: { status: "confirmed" },
      metadata: expect.objectContaining({
        fromStatus: "whatsapp_opened",
        toStatus: "confirmed",
      }),
    });

    // Reject content edits from dashboard
    const contentEditRes = await request(app)
      .patch(`/api/dashboard/orders/${newerId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ status: "cancelled", total: 1, items: [] });
    expect(contentEditRes.status).toBe(400);

    // Reject foreign-tenant order status update
    const foreignPatchRes = await request(app)
      .patch(`/api/dashboard/orders/${foreignOrderId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ status: "cancelled" });
    expect(foreignPatchRes.status).toBe(404);

    // Reject transitioning back to whatsapp_opened
    const invalidStatusRes = await request(app)
      .patch(`/api/dashboard/orders/${newerId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ status: "whatsapp_opened" });
    expect(invalidStatusRes.status).toBe(400);
  });

  it("handles concurrent duplicate attemptId race condition and never returns whatsappUrl on DB failure", async () => {
    const existingOrder = {
      _id: new mongoose.Types.ObjectId(),
      tenantId: tenantAId,
      attemptId: "attempt-race",
      reference: "ORD-RACE-01",
      status: "whatsapp_opened",
      total: 120,
      items: [],
      whatsappUrl: "https://wa.me/201280001553?text=race",
    };

    const OrderModel = (models as any).Order;
    let findCount = 0;
    vi.spyOn(OrderModel, "findOne").mockImplementation((() => {
      findCount += 1;
      // First lookup misses (simulating race), second lookup after 11000 finds the persisted order
      return makeQuery(findCount === 1 ? null : existingOrder) as any;
    }) as any);
    vi.spyOn(OrderModel, "create").mockImplementationOnce((async () => {
      const err: any = new Error("E11000 duplicate key");
      err.code = 11000;
      err.keyPattern = { tenantId: 1, attemptId: 1 };
      throw err;
    }) as any);

    const raceRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-race",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });
    expect(raceRes.status).toBe(200);
    expect(raceRes.body).toEqual({
      orderId: existingOrder._id.toString(),
      reference: "ORD-RACE-01",
      total: 120,
      whatsappUrl: "https://wa.me/201280001553?text=race",
    });

    // Persistence failure returns 500 with no whatsappUrl
    vi.spyOn(OrderModel, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(OrderModel, "create").mockRejectedValueOnce(new Error("DB write failed"));

    const failRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-db-fail",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
      });
    expect(failRes.status).toBe(500);
    expect(failRes.body.whatsappUrl).toBeUndefined();
  });

  it("rejects duplicate groupIndex and out-of-range group or choice indexes", async () => {
    const dupGroup = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-dup-group",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [
              { groupIndex: 0, choiceIndexes: [0] },
              { groupIndex: 0, choiceIndexes: [1] },
            ],
            note: "",
          },
        ],
      });
    expect(dupGroup.status).toBe(400);

    const outOfRangeChoice = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-oob-choice",
        locale: "ar",
        items: [
          {
            productId: pieceProductId.toString(),
            quantity: 1,
            choices: [{ groupIndex: 0, choiceIndexes: [99] }],
            note: "",
          },
        ],
      });
    expect(outOfRangeChoice.status).toBe(400);

    const outOfRangeGroup = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-oob-group",
        locale: "ar",
        items: [
          {
            productId: kgProductId.toString(),
            quantity: 0.5,
            choices: [{ groupIndex: 0, choiceIndexes: [0] }],
            note: "",
          },
        ],
      });
    expect(outOfRangeGroup.status).toBe(400);
  });

  it("rejects non-Arabic, numeric, or overly long customer names, invalid phones, and non-Arabic or symbol addresses with 400", async () => {
    const badNameRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-bad-name",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "delivery",
          name: "أحمد 123",
          phone: "01019267521",
          address: "المنزلة شارع الجيش",
        },
      });
    expect(badNameRes.status).toBe(400);

    const englishNameRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-en-name",
        locale: "en",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "pickup",
          name: "Mohamed Nasr",
          phone: "01019267521",
        },
      });
    expect(englishNameRes.status).toBe(400);

    const longNameRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-long-name",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "pickup",
          name: "محمد عبد الرحمن عبد الله أحمد السيد ابراهيم محمود",
          phone: "01019267521",
        },
      });
    expect(longNameRes.status).toBe(400);

    const badPhoneRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-bad-phone",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "pickup",
          name: "محمد نصر",
          phone: "01912345678",
        },
      });
    expect(badPhoneRes.status).toBe(400);

    const symbolAddressRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-symbol-address",
        locale: "ar",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "delivery",
          name: "محمد نصر",
          phone: "01019267521",
          address: "شارع الجيش @#$!",
        },
      });
    expect(symbolAddressRes.status).toBe(400);

    const englishAddressRes = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "attempt-en-address",
        locale: "en",
        items: [{ productId: kgProductId.toString(), quantity: 0.5, choices: [], note: "" }],
        customer: {
          orderType: "delivery",
          name: "محمد نصر",
          phone: "01019267521",
          address: "El Geish St Cairo",
        },
      });
    expect(englishAddressRes.status).toBe(400);
  });
});

describe("buildWhatsappMessage & buildWhatsappUrl branded receipt", () => {
  const sampleItem = (index: number) => ({
    productId: new mongoose.Types.ObjectId(),
    name: { ar: `صنف حلو رقم ${index}`, en: `Sweet ${index}` },
    salesUnit: "piece" as const,
    quantity: 1,
    basePrice: 50,
    unitPrice: 50,
    regularLineTotal: 50,
    discountAmount: 0,
    lineTotal: 50,
    note: "",
    choices: [],
  });

  it("uses keycap emojis for 1..10 and clean numeric fallback for 11+, preserves UTF-8 round-trip, and never claims confirmation", () => {
    const items = Array.from({ length: 12 }, (_, idx) => sampleItem(idx + 1));
    const url = buildWhatsappUrl({
      whatsappDigits: "201280001553",
      reference: "ORD-20261219-TEST12",
      locale: "en",
      items,
      total: 600,
      businessName: "حلواني وليد الطنطاوي",
      delivery: { feeMode: "free" },
      customer: {
        orderType: "delivery",
        name: "أحمد علي",
        phone: "01001234567",
        address: "شارع الجيش - المنزلة",
      },
    });

    expect(url.startsWith("https://api.whatsapp.com/send?phone=201280001553&text=")).toBe(true);
    const decoded = decodeWhatsappText(url);
    expect(decoded).not.toContain("\uFFFD");
    expect(decoded).toContain("1️⃣ *صنف حلو رقم 1*");
    expect(decoded).toContain("🔟 *صنف حلو رقم 10*");
    expect(decoded).toContain("*(11)* *صنف حلو رقم 11*");
    expect(decoded).toContain("*(12)* *صنف حلو رقم 12*");
    expect(decoded).toContain("🛵 التوصيل: مجاني");
    expect(decoded).not.toContain("(غير شامل رسوم التوصيل)");
    expect(decoded).toContain("🤎 شكرًا لاختيارك حلواني وليد الطنطاوي");
    expect(decoded).toContain("دايمًا بنحلّي لحظاتكم ✨");

    // Must never claim the order has been received or confirmed
    expect(decoded).not.toContain("تم استلام");
    expect(decoded).not.toContain("تم تأكيد");

    // Empty options, extras, and notes must be omitted
    expect(decoded).not.toContain("➕ الإضافات:");
    expect(decoded).not.toContain("📝 ملاحظة:");
    expect(decoded).not.toContain("📝 ملاحظات الطلب:");
  });

  it("adapts delivery section for by_area mode and standalone promotional offers", () => {
    const standaloneOfferId = new mongoose.Types.ObjectId();
    const msg = buildWhatsappMessage({
      reference: "ORD-20261219-OFFER1",
      locale: "ar",
      items: [
        {
          productId: standaloneOfferId,
          offerId: standaloneOfferId,
          offerTitle: { ar: "بوكس السعادة", en: "Happiness Box" },
          name: { ar: "بوكس السعادة", en: "Happiness Box" },
          salesUnit: "piece",
          quantity: 2,
          basePrice: 150,
          unitPrice: 120,
          regularLineTotal: 300,
          discountAmount: 60,
          lineTotal: 240,
          note: "مع بطاقة تهنئة",
          choices: [],
        },
      ],
      total: 240,
      delivery: { feeMode: "by_area", noteAr: "تُحدَّد رسوم التوصيل حسب المنطقة" },
      customer: {
        orderType: "delivery",
        name: "سارة محمود",
        phone: "01112223334",
        address: "حي الزهور",
      },
    });

    expect(msg).toContain("1️⃣ 🎁 *عرض: بوكس السعادة*");
    expect(msg).toContain("🍽️ الكمية: 2 عرض");
    expect(msg).toContain("📝 ملاحظة: مع بطاقة تهنئة");
    expect(msg).toContain("🏷️ السعر: *240 ج.م* (بدلًا من 300 ج.م)");
    expect(msg).toContain("🏷️ التوفير: 60 ج.م");
    expect(msg).toContain("🛵 التوصيل: تُحدَّد رسوم التوصيل حسب المنطقة");
    expect(msg).toContain("💰 *الإجمالي: 240 ج.م*\n(غير شامل رسوم التوصيل)");
  });
});
