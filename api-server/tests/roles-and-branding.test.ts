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
  Order,
  Product,
  Role,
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
    skip: vi.fn().mockImplementation((offset: number) =>
      makeQuery(Array.isArray(value) ? value.slice(offset) : value),
    ),
    limit: vi.fn().mockImplementation((max: number) =>
      makeQuery(Array.isArray(value) ? value.slice(0, max) : value),
    ),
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

describe("Super-admin custom roles, staff role assignment, audit role visibility, and branding defaults/footer", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  const orderId = new mongoose.Types.ObjectId();

  let passwordHash: string;
  let usersStore: Record<string, any>[];
  let rolesStore: Record<string, any>[];
  let tenantsStore: Record<string, any>[];
  let brandingsStore: Record<string, any>[];
  let productsStore: Record<string, any>[];
  let categoriesStore: Record<string, any>[];
  let ordersStore: Record<string, any>[];
  let auditStore: Record<string, any>[];
  let ownerCookie: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash("Pass12345!", 4);

    usersStore = [
      {
        _id: ownerId,
        tenantId,
        name: "Waleed Super Admin",
        email: "admin@waleed.test",
        passwordHash,
        role: "super-admin",
        active: true,
        mustChangePassword: false,
        tokenVersion: 0,
      },
    ];
    rolesStore = [];
    tenantsStore = [
      {
        _id: tenantId,
        name: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
        slug: "waleed-eltantawy",
        status: "active",
      },
    ];
    brandingsStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId,
        businessName: { ar: "اسم مخصص", en: "Custom Name" },
        primaryColor: "#000000",
        logo: "/custom.png",
      },
    ];
    categoriesStore = [
      { _id: new mongoose.Types.ObjectId(), tenantId, name: { ar: "حلويات", en: "Sweets" }, deletedAt: null },
    ];
    productsStore = [
      {
        _id: productId,
        tenantId,
        categoryId: categoriesStore[0]._id,
        name: { ar: "بقلاوة", en: "Baklava" },
        basePrice: 120,
        available: true,
        deletedAt: null,
      },
    ];
    ordersStore = [
      {
        _id: orderId,
        tenantId,
        reference: "ORD-20261204-0001",
        status: "whatsapp_opened",
        total: 120,
        items: [],
        createdAt: new Date(),
      },
    ];
    auditStore = [];

    ownerCookie = `menu_session=${jwt.sign({ sub: ownerId.toString(), tv: 0 }, env.jwtSecret)}`;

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
        if (filter.customRoleId?.$ne === null && !u.customRoleId) return false;
        return true;
      });
      return makeQuery(matched.map((u) => ({ ...u })));
    }) as any);

    vi.spyOn(User, "countDocuments").mockImplementation((async (filter: Record<string, any>) => {
      return usersStore.filter(
        (u) =>
          String(u.tenantId) === String(filter.tenantId) &&
          String(u.customRoleId) === String(filter.customRoleId),
      ).length;
    }) as any);

    vi.spyOn(User, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = { _id: new mongoose.Types.ObjectId(), createdAt: new Date(), ...doc };
      usersStore.push(created);
      return created;
    }) as any);

    vi.spyOn(User, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      const idx = usersStore.findIndex(
        (u) => String(u._id) === String(filter._id) && String(u.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      usersStore[idx] = { ...usersStore[idx], ...(update.$set ?? {}) };
      return makeQuery({ ...usersStore[idx] });
    }) as any);

    vi.spyOn(User, "updateMany").mockImplementation((async (filter: Record<string, any>, update: Record<string, any>) => {
      let modifiedCount = 0;
      for (let i = 0; i < usersStore.length; i += 1) {
        if (
          String(usersStore[i].tenantId) === String(filter.tenantId) &&
          String(usersStore[i].customRoleId) === String(filter.customRoleId)
        ) {
          usersStore[i] = { ...usersStore[i], ...(update.$set ?? {}) };
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    }) as any);

    vi.spyOn(Role, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = rolesStore.filter((r) => String(r.tenantId) === String(filter.tenantId));
      return makeQuery(matched.map((r) => ({ ...r })));
    }) as any);

    vi.spyOn(Role, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = rolesStore.find((r) => {
        if (filter.tenantId && String(r.tenantId) !== String(filter.tenantId)) return false;
        if (filter._id?.$ne && String(r._id) === String(filter._id.$ne)) return false;
        if (filter._id && !filter._id.$ne && String(r._id) !== String(filter._id)) return false;
        if (filter.nameNormalized && r.nameNormalized !== filter.nameNormalized) return false;
        return true;
      });
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Role, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = { _id: new mongoose.Types.ObjectId(), createdAt: new Date(), updatedAt: new Date(), ...doc };
      rolesStore.push(created);
      return created;
    }) as any);

    vi.spyOn(Role, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      const idx = rolesStore.findIndex(
        (r) => String(r._id) === String(filter._id) && String(r.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      rolesStore[idx] = { ...rolesStore[idx], ...(update.$set ?? {}), updatedAt: new Date() };
      return makeQuery({ ...rolesStore[idx] });
    }) as any);

    vi.spyOn(Role, "findOneAndDelete").mockImplementation(((filter: Record<string, any>) => {
      const idx = rolesStore.findIndex(
        (r) => String(r._id) === String(filter._id) && String(r.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      const [removed] = rolesStore.splice(idx, 1);
      return makeQuery(removed);
    }) as any);

    vi.spyOn(Tenant, "findById").mockImplementation(((id: any) => {
      const found = tenantsStore.find((t) => String(t._id) === String(id));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Branding, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = brandingsStore.find((b) => String(b.tenantId) === String(filter.tenantId));
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Branding, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      const idx = brandingsStore.findIndex((b) => String(b.tenantId) === String(filter.tenantId));
      if (idx === -1) return makeQuery(null);
      brandingsStore[idx] = { ...brandingsStore[idx], ...(update.$set ?? {}) };
      return makeQuery({ ...brandingsStore[idx] });
    }) as any);

    vi.spyOn(Product, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = productsStore.filter((p) => String(p.tenantId) === String(filter.tenantId));
      return makeQuery(matched.map((p) => ({ ...p })));
    }) as any);

    vi.spyOn(Product, "create").mockImplementation((async (doc: Record<string, any>) => {
      const created = { _id: new mongoose.Types.ObjectId(), ...doc };
      productsStore.push(created);
      return created;
    }) as any);

    vi.spyOn(Order, "find").mockImplementation(((filter: Record<string, any>) => {
      const matched = ordersStore.filter((o) => String(o.tenantId) === String(filter.tenantId));
      return makeQuery(matched.map((o) => ({ ...o })));
    }) as any);

    vi.spyOn(Order, "findOne").mockImplementation(((filter: Record<string, any>) => {
      const found = ordersStore.find(
        (o) => String(o._id) === String(filter._id) && String(o.tenantId) === String(filter.tenantId),
      );
      return makeQuery(found ? { ...found } : null);
    }) as any);

    vi.spyOn(Order, "findOneAndUpdate").mockImplementation(((filter: Record<string, any>, update: Record<string, any>) => {
      const idx = ordersStore.findIndex(
        (o) => String(o._id) === String(filter._id) && String(o.tenantId) === String(filter.tenantId),
      );
      if (idx === -1) return makeQuery(null);
      ordersStore[idx] = { ...ordersStore[idx], ...(update.$set ?? {}) };
      return makeQuery({ ...ordersStore[idx] });
    }) as any);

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
        if (filter.actorRole && entry.actorRole !== filter.actorRole) return false;
        if (filter.actorRoleName && entry.actorRoleName !== filter.actorRoleName) return false;
        if (filter.$or && Array.isArray(filter.$or)) {
          const ok = filter.$or.some((cond: any) => {
            if ("actorRoleName" in cond && typeof cond.actorRoleName === "string") {
              return (entry.actorRoleName || "") === cond.actorRoleName;
            }
            if (cond.actorRoleName?.$exists === false) {
              return !entry.actorRoleName;
            }
            return false;
          });
          if (!ok) return false;
        }
        if (filter.createdAt) {
          const ts = new Date(entry.createdAt || 0).getTime();
          if (filter.createdAt.$gte && ts < new Date(filter.createdAt.$gte).getTime()) return false;
          if (filter.createdAt.$lte && ts > new Date(filter.createdAt.$lte).getTime()) return false;
        }
        return true;
      });
      return makeQuery(matched.map((e) => ({ ...e })));
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lets super-admin manage custom roles, assign them to staff, enforces section permissions, and records roleName in audit logs", async () => {
    // 1. Create a custom "كاشير" role with orders: edit, products: view, everything else: none
    const roleCreate = await request(app)
      .post("/api/dashboard/roles")
      .set("Cookie", ownerCookie)
      .send({
        name: "كاشير الطلبات",
        description: "تأكيد الطلبات ومشاهدة المنتجات فقط",
        permissions: {
          orders: "edit",
          products: "view",
        },
      });
    expect(roleCreate.status).toBe(201);
    const cashierRoleId = roleCreate.body.role._id;
    expect(roleCreate.body.role.permissions.orders).toBe("edit");
    expect(roleCreate.body.role.permissions.products).toBe("view");
    expect(roleCreate.body.role.permissions.branding).toBe("none");

    // Duplicate role name is rejected with 409
    const dupRole = await request(app)
      .post("/api/dashboard/roles")
      .set("Cookie", ownerCookie)
      .send({ name: "كاشير الطلبات", permissions: {} });
    expect(dupRole.status).toBe(409);

    // 2. Assign the custom role when creating an employee
    const staffCreate = await request(app)
      .post("/api/dashboard/staff")
      .set("Cookie", ownerCookie)
      .send({
        name: "أحمد كاشير",
        email: "cashier@waleed.test",
        roleId: cashierRoleId,
      });
    expect(staffCreate.status).toBe(201);
    expect(staffCreate.body.user.customRoleId).toBe(cashierRoleId);
    expect(staffCreate.body.user.customRoleName).toBe("كاشير الطلبات");

    // Cannot delete role while assigned to an employee
    const deleteInUse = await request(app)
      .delete(`/api/dashboard/roles/${cashierRoleId}`)
      .set("Cookie", ownerCookie);
    expect(deleteInUse.status).toBe(409);

    // 3. Employee logs in, changes temp password, and uses permissions
    const cashierLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "cashier@waleed.test", password: staffCreate.body.temporaryPassword });
    expect(cashierLogin.status).toBe(200);
    expect(cashierLogin.body.user.customRoleName).toBe("كاشير الطلبات");
    expect(cashierLogin.body.user.permissions.orders).toBe("edit");
    const tempCookie = extractCookie(cashierLogin);

    const changedPass = await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", tempCookie)
      .send({ currentPassword: staffCreate.body.temporaryPassword, newPassword: "CashierNew!99" });
    expect(changedPass.status).toBe(200);
    const cashierCookie = extractCookie(changedPass);

    // Allowed: view products, confirm orders
    expect((await request(app).get("/api/dashboard/products").set("Cookie", cashierCookie)).status).toBe(200);
    const confirmOrder = await request(app)
      .patch(`/api/dashboard/orders/${orderId.toString()}/status`)
      .set("Cookie", cashierCookie)
      .send({ status: "confirmed" });
    expect(confirmOrder.status).toBe(200);

    // Denied (403): create product (only view), view branding, view staff, create roles
    expect(
      (await request(app).post("/api/dashboard/products").set("Cookie", cashierCookie).send({
        categoryId: categoriesStore[0]._id.toString(),
        name: { ar: "تورتة", en: "Cake" },
        basePrice: 100,
      })).status,
    ).toBe(403);
    expect((await request(app).get("/api/dashboard/branding").set("Cookie", cashierCookie)).status).toBe(403);
    expect((await request(app).get("/api/dashboard/staff").set("Cookie", cashierCookie)).status).toBe(403);
    expect(
      (await request(app).post("/api/dashboard/roles").set("Cookie", cashierCookie).send({
        name: "Hack",
        permissions: {},
      })).status,
    ).toBe(403);

    // 4. Audit logs clearly expose actor.roleName on the order status change!
    const logsRes = await request(app)
      .get("/api/dashboard/audit-logs")
      .set("Cookie", ownerCookie);
    expect(logsRes.status).toBe(200);
    const orderAudit = logsRes.body.logs.find((l: any) => l.entity === "order" && l.action === "status_change");
    expect(orderAudit).toBeTruthy();
    expect(orderAudit.actor.name).toBe("أحمد كاشير");
    expect(orderAudit.actor.roleName).toBe("كاشير الطلبات");

    // 5. Super-admin reassigns employee to default editor -> role can now be deleted
    const reassign = await request(app)
      .patch(`/api/dashboard/staff/${staffCreate.body.user._id}/role`)
      .set("Cookie", ownerCookie)
      .send({ roleId: null });
    expect(reassign.status).toBe(200);
    expect(reassign.body.user.customRoleId).toBeNull();

    const deleteRole = await request(app)
      .delete(`/api/dashboard/roles/${cashierRoleId}`)
      .set("Cookie", ownerCookie);
    expect(deleteRole.status).toBe(204);
  }, 20_000);

  it("returns branding defaults and persists configurable footer settings without social duplication", async () => {
    const defaultsRes = await request(app)
      .get("/api/dashboard/branding/defaults")
      .set("Cookie", ownerCookie);
    expect(defaultsRes.status).toBe(200);
    expect(defaultsRes.body).toMatchObject({
      businessName: { ar: "حلواني وليد الطنطاوي", en: "Waleed Eltantawy Patisserie" },
      primaryColor: "#186462",
      secondaryColor: "#cd914d",
      logo: "/logo.png",
      hero: {
        eyebrow: { ar: "حلو كل يوم", en: "A sweeter everyday" },
        title: { ar: "اختار حلو يومك", en: "Choose today’s treat" },
        logo: "",
      },
      footer: {
        showLogo: true,
        showShareButton: true,
      },
    });

    const patchRes = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", ownerCookie)
      .send({
        hero: {
          eyebrow: { ar: "حلويات طازجة", en: "Fresh sweets" },
          title: { ar: "أهلاً بك في منيو وليد", en: "Welcome to Waleed Menu" },
          description: { ar: "أطيب الحلويات الشرقية والغربية", en: "Finest oriental & western desserts" },
          logo: "https://cdn.example.com/hero-logo.webp",
        },
        footer: {
          tagline: { ar: "أطيب الحلويات الشرقية", en: "Finest oriental sweets" },
          note: { ar: "الأسعار تشمل الضريبة", en: "Prices include VAT" },
          showLogo: false,
          showShareButton: true,
        },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.hero).toEqual({
      eyebrow: { ar: "حلويات طازجة", en: "Fresh sweets" },
      title: { ar: "أهلاً بك في منيو وليد", en: "Welcome to Waleed Menu" },
      description: { ar: "أطيب الحلويات الشرقية والغربية", en: "Finest oriental & western desserts" },
      logo: "https://cdn.example.com/hero-logo.webp",
    });
    expect(patchRes.body.footer).toEqual({
      tagline: { ar: "أطيب الحلويات الشرقية", en: "Finest oriental sweets" },
      note: { ar: "الأسعار تشمل الضريبة", en: "Prices include VAT" },
      showLogo: false,
      showShareButton: true,
    });
  });

  it("filters audit logs by date range and role, and supports skip/limit pagination with hasMore", async () => {
    auditStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId,
        actorName: "Owner",
        actorEmail: "admin@waleed.test",
        actorRole: "super-admin",
        actorRoleName: "",
        action: "create",
        entity: "product",
        summary: "Log 1",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId,
        actorName: "Cashier",
        actorEmail: "cashier@waleed.test",
        actorRole: "editor",
        actorRoleName: "كاشير الطلبات",
        action: "status_change",
        entity: "order",
        summary: "Log 2",
        createdAt: new Date("2026-12-03T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        tenantId,
        actorName: "Cashier",
        actorEmail: "cashier@waleed.test",
        actorRole: "editor",
        actorRoleName: "كاشير الطلبات",
        action: "status_change",
        entity: "order",
        summary: "Log 3",
        createdAt: new Date("2026-12-04T10:00:00.000Z"),
      },
    );

    const badDate = await request(app)
      .get("/api/dashboard/audit-logs?from=2026-02-31&to=2026-12-04")
      .set("Cookie", ownerCookie);
    expect(badDate.status).toBe(400);

    const dateFiltered = await request(app)
      .get("/api/dashboard/audit-logs?from=2026-12-03&to=2026-12-04")
      .set("Cookie", ownerCookie);
    expect(dateFiltered.status).toBe(200);
    expect(dateFiltered.body.logs).toHaveLength(2);
    expect(dateFiltered.body.logs.map((l: any) => l.summary)).toEqual(["Log 3", "Log 2"]);

    const roleFiltered = await request(app)
      .get(`/api/dashboard/audit-logs?role=${encodeURIComponent("كاشير الطلبات")}`)
      .set("Cookie", ownerCookie);
    expect(roleFiltered.status).toBe(200);
    expect(roleFiltered.body.logs).toHaveLength(2);

    const page1 = await request(app)
      .get("/api/dashboard/audit-logs?limit=2&skip=0")
      .set("Cookie", ownerCookie);
    expect(page1.status).toBe(200);
    expect(page1.body.logs).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextSkip).toBe(2);

    const page2 = await request(app)
      .get("/api/dashboard/audit-logs?limit=2&skip=2")
      .set("Cookie", ownerCookie);
    expect(page2.status).toBe(200);
    expect(page2.body.logs).toHaveLength(1);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.nextSkip).toBeNull();
  });
});
