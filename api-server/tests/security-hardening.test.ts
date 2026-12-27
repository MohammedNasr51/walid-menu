import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import { getVisitorIpKey } from "../src/middleware/rate-limit-ip.ts";
import { AuditLog, Branding, Product, User } from "../src/models.ts";

const makeQuery = <T>(value: T) => ({
  lean: vi.fn().mockResolvedValue(value),
  then: (resolve: (v: T) => void, reject?: (e: any) => void) => Promise.resolve(value).then(resolve, reject),
});

describe("OWASP security hardening controls", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let authCookie: string;

  beforeEach(() => {
    authCookie = `menu_session=${jwt.sign({ sub: userId.toString(), tv: 0 }, env.jwtSecret)}`;
    vi.spyOn(User, "findById").mockReturnValue(
      makeQuery({
        _id: userId,
        tenantId,
        name: "Owner",
        email: "owner@test.com",
        role: "owner",
        active: true,
        mustChangePassword: false,
        tokenVersion: 0,
      }) as any,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks state-changing dashboard requests from unauthorized cross-site Origins (CSRF A01)", async () => {
    const res = await request(app)
      .post("/api/dashboard/categories")
      .set("Cookie", authCookie)
      .set("Origin", "https://evil-attacker.example")
      .send({ name: { ar: "اختبار", en: "Test" } });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Cross-site request blocked/i);
  });

  it("rejects malformed ObjectIds on dashboard CRUD routes with 400 instead of 500", async () => {
    const res = await request(app)
      .patch("/api/dashboard/products/not-a-valid-object-id")
      .set("Cookie", authCookie)
      .send({ basePrice: 50 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid resource ID/i);
  });

  it("rejects javascript: URLs in product image and branding logo payloads", async () => {
    const badProduct = await request(app)
      .post("/api/dashboard/products")
      .set("Cookie", authCookie)
      .send({
        categoryId: new mongoose.Types.ObjectId().toString(),
        name: { ar: "منتج", en: "Product" },
        basePrice: 25,
        image: "javascript:alert(1)",
      });
    expect(badProduct.status).toBe(400);

    const badBranding = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", authCookie)
      .send({ logo: "javascript:alert(document.cookie)" });
    expect(badBranding.status).toBe(400);
  });

  it("strips disallowed mass-assignment fields on PATCH /api/dashboard/branding", async () => {
    const findOneAndUpdateSpy = vi.spyOn(Branding, "findOneAndUpdate").mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      tenantId,
      businessName: { ar: "وليد", en: "Waleed" },
      primaryColor: "#186462",
    } as any);
    vi.spyOn(Branding, "findOne").mockReturnValue(makeQuery({ tenantId, logo: "/logo.png" }) as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);

    const res = await request(app)
      .patch("/api/dashboard/branding")
      .set("Cookie", authCookie)
      .send({
        _id: "injected",
        tenantId: new mongoose.Types.ObjectId().toString(),
        role: "super-admin",
        primaryColor: "#186462",
        businessName: { ar: "<b>وليد</b>", en: "Waleed" },
      });

    expect(res.status).toBe(200);
    const setPayload = (findOneAndUpdateSpy.mock.calls[0]?.[1] as any)?.$set;
    expect(setPayload).toEqual({
      primaryColor: "#186462",
      businessName: { ar: "bوليد/b", en: "Waleed" },
    });
    expect(setPayload._id).toBeUndefined();
    expect(setPayload.tenantId).toBeUndefined();
    expect(setPayload.role).toBeUndefined();
  });

  it("rejects negative prices on product creation", async () => {
    const createSpy = vi.spyOn(Product, "create");
    const res = await request(app)
      .post("/api/dashboard/products")
      .set("Cookie", authCookie)
      .send({
        categoryId: new mongoose.Types.ObjectId().toString(),
        name: { ar: "منتج", en: "Item" },
        basePrice: -50,
      });

    expect(res.status).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("exposes both /health and /api/health with 200 OK for VPS deploys and monitors", async () => {
    const rootHealth = await request(app).get("/health");
    expect(rootHealth.status).toBe(200);
    expect(rootHealth.body).toEqual({ ok: true, status: "ok" });

    const apiHealth = await request(app).get("/api/health");
    expect(apiHealth.status).toBe(200);
    expect(apiHealth.body).toEqual({ ok: true, status: "ok" });
  });

  it("extracts real visitor IP from cf-connecting-ip and normalizes IPv4-mapped / IPv6 addresses", () => {
    expect(
      getVisitorIpKey({ headers: { "cf-connecting-ip": "203.0.113.42" }, ip: "127.0.0.1" } as any),
    ).toBe("203.0.113.42");
    expect(
      getVisitorIpKey({ headers: {}, ip: "::ffff:198.51.100.7" } as any),
    ).toBe("198.51.100.7");
    expect(
      getVisitorIpKey({ headers: { "cf-connecting-ip": "2001:db8:abcd:0012:ffff:1111:2222:3333" } } as any),
    ).toBe("2001:db8:abcd:0012::/64");
  });
});
