import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import {
  AuditLog,
  Branding,
  Category,
  Location,
  Order,
  Product,
  Tenant,
  User,
} from "../src/models.ts";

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
    limit: vi.fn().mockImplementation((max: number) => {
      if (Array.isArray(value)) return makeQuery(value.slice(0, max));
      return makeQuery(value);
    }),
    lean: vi.fn().mockResolvedValue(value),
    then: (resolve: (v: T) => void, reject?: (e: any) => void) =>
      Promise.resolve(value).then(resolve, reject),
  };
  return query;
};

const extractCookie = (response: request.Response): string => {
  const cookies = response.headers["set-cookie"];
  if (!Array.isArray(cookies) || cookies.length === 0) return "";
  return cookies[0].split(";")[0];
};

describe("Phase A: staff accounts, permissions, disabled sessions, and complete audit log", () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const ownerAId = new mongoose.Types.ObjectId();
  const editorBId = new mongoose.Types.ObjectId();
  const brandingAId = new mongoose.Types.ObjectId();
  const categoryAId = new mongoose.Types.ObjectId();
  const productAId = new mongoose.Types.ObjectId();
  const locationAId = new mongoose.Types.ObjectId();
  const orderAId = new mongoose.Types.ObjectId();

  let ownerPasswordHash: string;
  let usersStore: Record<string, any>[];
  let tenantsStore: Record<string, any>[];
  let brandingsStore: Record<string, any>[];
  let categoriesStore: Record<string, any>[];
  let productsStore: Record<string, any>[];
  let locationsStore: Record<string, any>[];
  let ordersStore: Record<string, any>[];
  let auditStore: Record<string, any>[];

  let ownerACookie: string;

  beforeEach(async () => {
    // Low cost hash for fast unit tests
    ownerPasswordHash = await bcrypt.hash("OwnerPass123!", 4);

    // Legacy seeded owner without explicit active/mustChangePassword/tokenVersion fields
    usersStore = [
      {
        _id: ownerAId,
        tenantId: tenantAId,
        name: "Demo Owner",
        email: "owner@waleed-menu.demo",
        passwordHash: ownerPasswordHash,
        role: "owner",
        createdAt: new Date("2026-11-20T10:00:00Z"),
      },
      {
        _id: editorBId,
        tenantId: tenantBId,
        name: "Tenant B Editor",
        email: "editor@tenant-b.test",
        passwordHash: ownerPasswordHash,
        role: "editor",
        active: true,
        mustChangePassword: false,
        tokenVersion: 0,
        createdAt: new Date("2026-11-21T10:00:00Z"),
      },
    ];

    tenantsStore = [
      {
        _id: tenantAId,
        slug: "waleed-eltantawy",
        status: "active",
        orderingWhatsapp: "201280001553",
      },
      {
        _id: tenantBId,
        slug: "other-cafe",
        status: "active",
        orderingWhatsapp: "201000000001",
      },
    ];

    brandingsStore = [
      {
        _id: brandingAId,
        tenantId: tenantAId,
        businessName: { ar: "حلواني وليد", en: "Waleed" },
        primaryColor: "#186462",
        logo: "/logo.png",
      },
    ];

    categoriesStore = [
      {
        _id: categoryAId,
        tenantId: tenantAId,
        name: { ar: "حلويات شرقية", en: "Oriental Sweets" },
        visible: true,
        sortOrder: 0,
        deletedAt: null,
      },
    ];

    productsStore = [
      {
        _id: productAId,
        tenantId: tenantAId,
        categoryId: categoryAId,
        name: { ar: "بقلاوة", en: "Baklava" },
        basePrice: 120,
        salesUnit: "kg",
        available: true,
        sortOrder: 0,
        deletedAt: null,
      },
    ];

    locationsStore = [
      {
        _id: locationAId,
        tenantId: tenantAId,
        label: { ar: "الفرع الأول", en: "Branch 1" },
        phone: "01280001553",
        visible: true,
        sortOrder: 0,
      },
    ];

    ordersStore = [
      {
        _id: orderAId,
        tenantId: tenantAId,
        reference: "ORD-20261128-ABC123",
        status: "whatsapp_opened",
        total: 120,
        items: [],
        createdAt: new Date("2026-11-28T01:00:00Z"),
      },
    ];

    auditStore = [];

    ownerACookie = `menu_session=${jwt.sign({ sub: ownerAId.toString() }, env.jwtSecret)}`;

    vi.spyOn(User, "findById").mockImplementation(((id: any) => {
      const found = usersStore.find((u) => String(u._id) === String(id));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(User, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = usersStore.find((u) => {
        if (filter._id && String(u._id) !== String(filter._id)) return false;
        if (filter.tenantId && String(u.tenantId) !== String(filter.tenantId)) return false;
        if (filter.email && u.email !== filter.email) return false;
        return true;
      });
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(User, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = usersStore.filter((u) => {
        if (filter.tenantId && String(u.tenantId) !== String(filter.tenantId)) return false;
        if (filter._id?.$in) {
          const ids = filter._id.$in.map((id: any) => String(id));
          if (!ids.includes(String(u._id))) return false;
        }
        return true;
      });
      return makeQuery(matched.map((u) => ({ ...u })));
    }) as any);

    vi.spyOn(User, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      };
      usersStore.push(created);
      return created;
    }) as any);

    vi.spyOn(User, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      const idx = usersStore.findIndex(
        (u) =>
          String(u._id) === String(filter._id) &&
          String(u.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      usersStore[idx] = { ...usersStore[idx], ...(update.$set ?? {}), updatedAt: new Date() };
      return makeQuery({ ...usersStore[idx] });
    }) as any);

    vi.spyOn(Tenant, "findById").mockImplementation(((id: any) => {
      const found = tenantsStore.find((t) => String(t._id) === String(id));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Tenant, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      const idx = tenantsStore.findIndex((t) => String(t._id) === String(filter._id));
      if (idx === -1) return makeQuery(null);
      tenantsStore[idx] = { ...tenantsStore[idx], ...(update.$set ?? {}) };
      return makeQuery({ ...tenantsStore[idx] });
    }) as any);

    vi.spyOn(Branding, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = brandingsStore.find((b) => String(b.tenantId) === String(filter.tenantId));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Branding, "findOneAndUpdate").mockImplementation(((
      filter: Record<string, any>,
      update: Record<string, any>,
    ) => {
      const idx = brandingsStore.findIndex((b) => String(b.tenantId) === String(filter.tenantId));
      if (idx === -1) return makeQuery(null);
      brandingsStore[idx] = { ...brandingsStore[idx], ...(update.$set ?? {}) };
      return makeQuery({ ...brandingsStore[idx] });
    }) as any);

    const mockCrudModel = (model: any, store: Record<string, any>[]) => {
      vi.spyOn(model, "find").mockImplementation(((filter: Record<string, any>) => {
        const matched = store.filter((doc) => String(doc.tenantId) === String(filter.tenantId));
        return makeQuery(matched.map((d) => ({ ...d })));
      }) as any);
      vi.spyOn(model, "findOne").mockImplementation(((filter: Record<string, any>) => {
        const found = store.find(
          (doc) =>
            String(doc._id) === String(filter._id) &&
            String(doc.tenantId) === String(filter.tenantId),
        );
        return makeQuery(found ? { ...found } : null);
      }) as any);
      vi.spyOn(model, "create").mockImplementation((async (doc: Record<string, any>) => {
        const created = { _id: new mongoose.Types.ObjectId(), deletedAt: null, ...doc };
        store.push(created);
        return created;
      }) as any);
      vi.spyOn(model, "findOneAndUpdate").mockImplementation(((
        filter: Record<string, any>,
        update: Record<string, any>,
      ) => {
        const idx = store.findIndex(
          (doc) =>
            String(doc._id) === String(filter._id) &&
            String(doc.tenantId) === String(filter.tenantId),
        );
        if (idx === -1) return makeQuery(null);
        const next = { ...store[idx], ...(update.$set ?? {}) };
        if (update.$unset) {
          for (const key of Object.keys(update.$unset)) delete next[key];
        }
        store[idx] = next;
        return makeQuery({ ...next });
      }) as any);
    };

    mockCrudModel(Category, categoriesStore);
    mockCrudModel(Product, productsStore);
    mockCrudModel(Location, locationsStore);
    mockCrudModel(Order, ordersStore);

    vi.spyOn(AuditLog, "create").mockImplementation((async (entry: Record<string, any>) => {
      const created = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(Date.now() + auditStore.length * 1000),
        ...entry,
      };
      auditStore.push(created);
      return created;
    }) as any);

    vi.spyOn(AuditLog, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = auditStore.filter((entry) => {
        if (filter.tenantId && String(entry.tenantId) !== String(filter.tenantId)) return false;
        if (filter.entity?.$in && !filter.entity.$in.includes(entry.entity)) return false;
        if (filter.action && entry.action !== filter.action) return false;
        return true;
      });
      return makeQuery(matched.map((entry) => ({ ...entry })));
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps legacy seeded owner usable and lets owner create, list, reset, and disable editors with forced first-login password change", async () => {
    // 1. Existing seeded owner logs in cleanly
    const ownerLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "owner@waleed-menu.demo", password: "OwnerPass123!" });
    expect(ownerLogin.status).toBe(200);
    expect(ownerLogin.body.user.role).toBe("owner");
    expect(ownerLogin.body.user.mustChangePassword).toBe(false);
    const liveOwnerCookie = extractCookie(ownerLogin);

    // 2. Owner creates an editor account and gets a one-time temporaryPassword
    const createRes = await request(app)
      .post("/api/dashboard/staff")
      .set("Cookie", liveOwnerCookie)
      .send({ name: "Sara Cashier", email: "sara@waleed.test" });

    expect(createRes.status).toBe(201);
    expect(createRes.body.user).toMatchObject({
      name: "Sara Cashier",
      email: "sara@waleed.test",
      role: "editor",
      active: true,
      mustChangePassword: true,
    });
    const tempPassword = createRes.body.temporaryPassword;
    expect(typeof tempPassword).toBe("string");
    expect(tempPassword.length).toBeGreaterThanOrEqual(12);
    const editorId = createRes.body.user._id;

    // 3. Listing staff never exposes passwordHash or temporaryPassword
    const listRes = await request(app)
      .get("/api/dashboard/staff")
      .set("Cookie", liveOwnerCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.users).toHaveLength(2);
    expect(JSON.stringify(listRes.body)).not.toContain("passwordHash");
    expect(JSON.stringify(listRes.body)).not.toContain(tempPassword);

    // 4. Duplicate email rejected
    const dupRes = await request(app)
      .post("/api/dashboard/staff")
      .set("Cookie", liveOwnerCookie)
      .send({ name: "Duplicate", email: "SARA@waleed.test" });
    expect(dupRes.status).toBe(409);

    // 5. Role escalation rejected
    const escalateRes = await request(app)
      .post("/api/dashboard/staff")
      .set("Cookie", liveOwnerCookie)
      .send({ name: "Bad Role", email: "bad@waleed.test", role: "super-admin" });
    expect(escalateRes.status).toBe(400);

    // 6. Editor logs in with temporaryPassword -> mustChangePassword blocks dashboard until password changed
    const editorLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "sara@waleed.test", password: tempPassword });
    expect(editorLogin.status).toBe(200);
    expect(editorLogin.body.user.mustChangePassword).toBe(true);
    const initialEditorCookie = extractCookie(editorLogin);

    const blockedDashboard = await request(app)
      .get("/api/dashboard/orders")
      .set("Cookie", initialEditorCookie);
    expect(blockedDashboard.status).toBe(403);
    expect(blockedDashboard.body.code).toBe("PASSWORD_CHANGE_REQUIRED");

    // 7. Editor changes password -> gets fresh session, old session invalidated
    const changePassRes = await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", initialEditorCookie)
      .send({ currentPassword: tempPassword, newPassword: "SaraNewPassword!9" });
    expect(changePassRes.status).toBe(200);
    expect(changePassRes.body.user.mustChangePassword).toBe(false);
    const activeEditorCookie = extractCookie(changePassRes);

    const oldCookieMe = await request(app).get("/api/auth/me").set("Cookie", initialEditorCookie);
    expect(oldCookieMe.status).toBe(401);

    // Active editor can read orders, but is forbidden from staff, audit-logs, and ordering-settings PATCH
    expect(
      (await request(app).get("/api/dashboard/orders").set("Cookie", activeEditorCookie)).status,
    ).toBe(200);
    expect(
      (await request(app).get("/api/dashboard/staff").set("Cookie", activeEditorCookie)).status,
    ).toBe(403);
    expect(
      (await request(app).post("/api/dashboard/staff").set("Cookie", activeEditorCookie).send({
        name: "No", email: "no@waleed.test",
      })).status,
    ).toBe(403);
    expect(
      (await request(app).get("/api/dashboard/audit-logs").set("Cookie", activeEditorCookie)).status,
    ).toBe(403);
    expect(
      (await request(app).patch("/api/dashboard/ordering-settings").set("Cookie", activeEditorCookie).send({
        orderingWhatsapp: "+201001234567",
      })).status,
    ).toBe(403);

    // 8. Owner resets editor password -> invalidates active editor session and returns new one-time password
    const resetRes = await request(app)
      .post(`/api/dashboard/staff/${editorId}/reset-password`)
      .set("Cookie", liveOwnerCookie);
    expect(resetRes.status).toBe(200);
    const resetTempPassword = resetRes.body.temporaryPassword;
    expect(resetTempPassword).toBeTruthy();
    expect(resetRes.body.user.mustChangePassword).toBe(true);

    const revokedAfterReset = await request(app)
      .get("/api/dashboard/orders")
      .set("Cookie", activeEditorCookie);
    expect(revokedAfterReset.status).toBe(401);

    // Editor logs in again with reset password
    const relogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "sara@waleed.test", password: resetTempPassword });
    expect(relogin.status).toBe(200);
    const secondEditorCookie = extractCookie(relogin);

    // 9. Owner disables editor -> existing session ceases to authorize AND login is rejected
    const disableRes = await request(app)
      .patch(`/api/dashboard/staff/${editorId}/status`)
      .set("Cookie", liveOwnerCookie)
      .send({ active: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.user.active).toBe(false);

    const disabledMe = await request(app).get("/api/auth/me").set("Cookie", secondEditorCookie);
    expect(disabledMe.status).toBe(401);

    const disabledLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "sara@waleed.test", password: resetTempPassword });
    expect(disabledLogin.status).toBe(403);

    // 10. Audit entries never contain plaintext passwords, hashes, or tokens
    const serializedAudits = JSON.stringify(auditStore);
    expect(serializedAudits).not.toContain(tempPassword);
    expect(serializedAudits).not.toContain("SaraNewPassword!9");
    expect(serializedAudits).not.toContain(resetTempPassword);
    expect(serializedAudits).not.toContain("passwordHash");
  }, 20_000);

  it("enforces cross-tenant isolation on staff management and audit logs, and blocks disabling owner", async () => {
    // Cannot disable self
    const selfDisable = await request(app)
      .patch(`/api/dashboard/staff/${ownerAId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ active: false });
    expect(selfDisable.status).toBe(400);

    // Cannot disable or reset foreign tenant's editor
    const foreignDisable = await request(app)
      .patch(`/api/dashboard/staff/${editorBId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ active: false });
    expect(foreignDisable.status).toBe(404);

    const foreignReset = await request(app)
      .post(`/api/dashboard/staff/${editorBId.toString()}/reset-password`)
      .set("Cookie", ownerACookie);
    expect(foreignReset.status).toBe(404);

    // Audit log isolation + legacy record handling
    auditStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantAId,
        userId: ownerAId,
        action: "create",
        entity: "products", // legacy shape without summary/before/after/actorName
        entityId: productAId,
        createdAt: new Date("2026-11-25T10:00:00Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenantBId,
        userId: editorBId,
        actorName: "Tenant B Editor",
        action: "update",
        entity: "product",
        entityId: new mongoose.Types.ObjectId(),
        summary: "Secret tenant B change",
        before: { basePrice: 10 },
        after: { basePrice: 20 },
        createdAt: new Date("2026-11-28T02:00:00Z"),
      },
    );

    const auditRes = await request(app)
      .get("/api/dashboard/audit-logs")
      .set("Cookie", ownerACookie);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs).toHaveLength(1);
    expect(auditRes.body.logs[0]).toMatchObject({
      entity: "product",
      action: "create",
      isLegacy: true,
      actor: {
        userId: ownerAId.toString(),
        name: "Demo Owner",
        email: "owner@waleed-menu.demo",
        role: "owner",
      },
    });
    expect(JSON.stringify(auditRes.body)).not.toContain("Secret tenant B change");
  });

  it("records structured tenant-scoped audit logs for every mutation family", async () => {
    // Branding update (also verify base64 image is redacted)
    const brandingRes = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", ownerACookie)
      .send({ primaryColor: "#112233", logo: "data:image/png;base64,AAAA" });
    expect(brandingRes.status).toBe(200);

    // Category create, update, delete
    const catCreate = await request(app)
      .post("/api/dashboard/categories")
      .set("Cookie", ownerACookie)
      .send({ name: { ar: "مشروبات", en: "Drinks" }, visible: true, sortOrder: 1 });
    expect(catCreate.status).toBe(201);
    const catUpdate = await request(app)
      .patch(`/api/dashboard/categories/${catCreate.body._id}`)
      .set("Cookie", ownerACookie)
      .send({ visible: false });
    expect(catUpdate.status).toBe(200);
    const catDelete = await request(app)
      .delete(`/api/dashboard/categories/${catCreate.body._id}`)
      .set("Cookie", ownerACookie);
    expect(catDelete.status).toBe(200);

    // Product create, update, delete, restore
    const prodCreate = await request(app)
      .post("/api/dashboard/products")
      .set("Cookie", ownerACookie)
      .send({
        categoryId: categoryAId.toString(),
        name: { ar: "كنافة", en: "Kunafa" },
        basePrice: 150,
        salesUnit: "kg",
        available: true,
      });
    expect(prodCreate.status).toBe(201);
    const prodUpdate = await request(app)
      .patch(`/api/dashboard/products/${prodCreate.body._id}`)
      .set("Cookie", ownerACookie)
      .send({ basePrice: 180 });
    expect(prodUpdate.status).toBe(200);
    const prodDelete = await request(app)
      .delete(`/api/dashboard/products/${prodCreate.body._id}`)
      .set("Cookie", ownerACookie);
    expect(prodDelete.status).toBe(200);
    const prodRestore = await request(app)
      .post(`/api/dashboard/products/${prodCreate.body._id}/restore`)
      .set("Cookie", ownerACookie);
    expect(prodRestore.status).toBe(200);

    // Location create, update, delete
    const locCreate = await request(app)
      .post("/api/dashboard/locations")
      .set("Cookie", ownerACookie)
      .send({ label: { ar: "الفرع الجديد", en: "New Branch" }, phone: "01000000000", visible: true });
    expect(locCreate.status).toBe(201);
    const locUpdate = await request(app)
      .patch(`/api/dashboard/locations/${locCreate.body._id}`)
      .set("Cookie", ownerACookie)
      .send({ phone: "01099999999" });
    expect(locUpdate.status).toBe(200);
    const locDelete = await request(app)
      .delete(`/api/dashboard/locations/${locCreate.body._id}`)
      .set("Cookie", ownerACookie);
    expect(locDelete.status).toBe(200);

    // Order status change
    const orderStatus = await request(app)
      .patch(`/api/dashboard/orders/${orderAId.toString()}/status`)
      .set("Cookie", ownerACookie)
      .send({ status: "confirmed" });
    expect(orderStatus.status).toBe(200);

    // Ordering settings update
    const waUpdate = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerACookie)
      .send({ orderingWhatsapp: "+20 100 555 4444" });
    expect(waUpdate.status).toBe(200);

    // Verify GET /api/dashboard/audit-logs returns all families with concise before/after
    const auditRes = await request(app)
      .get("/api/dashboard/audit-logs?limit=50")
      .set("Cookie", ownerACookie);
    expect(auditRes.status).toBe(200);

    const pairs = auditRes.body.logs.map((l: any) => `${l.entity}:${l.action}`);
    expect(pairs).toEqual(
      expect.arrayContaining([
        "branding:update",
        "category:create",
        "category:update",
        "category:delete",
        "product:create",
        "product:update",
        "product:delete",
        "product:restore",
        "location:create",
        "location:update",
        "location:delete",
        "order:status_change",
        "ordering_settings:update",
      ]),
    );

    const brandingAudit = auditRes.body.logs.find((l: any) => l.entity === "branding");
    expect(brandingAudit.before).toMatchObject({ primaryColor: "#186462" });
    expect(brandingAudit.after).toMatchObject({ primaryColor: "#112233", logo: "[image-data]" });

    const prodUpdateAudit = auditRes.body.logs.find(
      (l: any) => l.entity === "product" && l.action === "update",
    );
    expect(prodUpdateAudit.before).toEqual({ basePrice: 150 });
    expect(prodUpdateAudit.after).toEqual({ basePrice: 180 });

    // Entity filter query works
    const filteredOrders = await request(app)
      .get("/api/dashboard/audit-logs?entity=order")
      .set("Cookie", ownerACookie);
    expect(filteredOrders.status).toBe(200);
    expect(filteredOrders.body.logs).toHaveLength(1);
    expect(filteredOrders.body.logs[0].entity).toBe("order");
  });
});
