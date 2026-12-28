import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import { AuditLog, Branding, Category, Offer, Product, User } from "../src/models.ts";
import { detectImageMimeType, extractTenantR2ObjectKey } from "../src/cloudflare-storage.ts";

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const makeQuery = <T>(value: T) => ({
  lean: vi.fn().mockResolvedValue(value),
  then: (resolve: (v: T) => void, reject?: (e: any) => void) => Promise.resolve(value).then(resolve, reject),
});

describe("Cloudflare R2 HD image upload endpoint", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let authCookie: string;
  const originalEnv = { ...process.env };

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
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it("detects genuine PNG/JPEG/WebP magic bytes and rejects fake text payloads", () => {
    expect(detectImageMimeType(VALID_PNG)).toBe("image/png");
    expect(detectImageMimeType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });

  it("rejects unauthenticated requests", async () => {
    const res = await request(app)
      .post("/api/dashboard/uploads/image?folder=products")
      .set("Content-Type", "image/png")
      .send(VALID_PNG);
    expect(res.status).toBe(401);
  });

  it("uploads valid HD PNG to Cloudflare R2 and returns the public URL", async () => {
    process.env.CF_ACCOUNT_ID = "acc123";
    process.env.CF_R2_BUCKET = "waleed-media";
    process.env.CF_R2_API_TOKEN = "secret-r2-token";
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app)
      .post("/api/dashboard/uploads/image?folder=products")
      .set("Cookie", authCookie)
      .set("Content-Type", "image/png")
      .send(VALID_PNG);

    expect(res.status).toBe(201);
    expect(res.body.provider).toBe("cloudflare-r2");
    expect(res.body.mimeType).toBe("image/png");
    expect(res.body.url).toMatch(
      new RegExp(`^https://pub-demo\\.r2\\.dev/tenants/${tenantId.toString()}/products/[a-f0-9-]+\\.png$`),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toContain("/accounts/acc123/r2/buckets/waleed-media/objects/tenants/");
    expect(calledInit.method).toBe("PUT");
    expect(calledInit.headers.Authorization).toBe("Bearer secret-r2-token");
  });

  it("rejects spoofed non-image files and SVG payloads", async () => {
    process.env.CF_ACCOUNT_ID = "acc123";
    process.env.CF_R2_BUCKET = "waleed-media";
    process.env.CF_R2_API_TOKEN = "secret-r2-token";
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";

    const fakePng = await request(app)
      .post("/api/dashboard/uploads/image?folder=products")
      .set("Cookie", authCookie)
      .set("Content-Type", "image/png")
      .send(Buffer.from("not actually a png file at all"));
    expect(fakePng.status).toBe(400);

    const svgAttempt = await request(app)
      .post("/api/dashboard/uploads/image?folder=products")
      .set("Cookie", authCookie)
      .set("Content-Type", "image/svg+xml")
      .send(Buffer.from("<svg></svg>"));
    expect(svgAttempt.status).toBe(400);
  });

  it("returns 503 with clear message when Cloudflare storage env vars are not configured", async () => {
    delete process.env.CF_ACCOUNT_ID;
    delete process.env.CF_R2_BUCKET;
    delete process.env.CF_R2_API_TOKEN;
    delete process.env.CF_API_TOKEN;
    delete process.env.CF_R2_PUBLIC_URL;
    delete process.env.CF_IMAGES_API_TOKEN;

    const res = await request(app)
      .post("/api/dashboard/uploads/image?folder=offers")
      .set("Cookie", authCookie)
      .set("Content-Type", "image/png")
      .send(VALID_PNG);
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/Cloudflare image storage is not configured/i);
  });

  it("extracts only valid tenant-scoped R2 object keys and blocks cross-tenant or traversal URLs", () => {
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";
    const ownUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/abc-123.webp`;
    expect(extractTenantR2ObjectKey(ownUrl, tenantId.toString())).toBe(
      `tenants/${tenantId.toString()}/products/abc-123.webp`,
    );
    expect(
      extractTenantR2ObjectKey(
        `https://pub-demo.r2.dev/tenants/other-tenant/products/abc-123.webp`,
        tenantId.toString(),
      ),
    ).toBeNull();
    expect(
      extractTenantR2ObjectKey(
        `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/../secret.webp`,
        tenantId.toString(),
      ),
    ).toBeNull();
    expect(extractTenantR2ObjectKey("/products/local.jpg", tenantId.toString())).toBeNull();
  });

  it("also extracts valid tenant-scoped keys from CF_R2_LEGACY_PUBLIC_URLS during domain migration", () => {
    process.env.CF_R2_PUBLIC_URL = "https://media.waleed-eltantawy.com";
    process.env.CF_R2_LEGACY_PUBLIC_URLS = "https://pub-demo.r2.dev";
    const legacyUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/old-item.webp`;
    expect(extractTenantR2ObjectKey(legacyUrl, tenantId.toString())).toBe(
      `tenants/${tenantId.toString()}/products/old-item.webp`,
    );
    expect(
      extractTenantR2ObjectKey(`https://evil.example/tenants/${tenantId.toString()}/products/old-item.webp`, tenantId.toString()),
    ).toBeNull();
  });

  it("deletes a product's R2 image when the product is deleted and no other item references it", async () => {
    process.env.CF_ACCOUNT_ID = "acc123";
    process.env.CF_R2_BUCKET = "waleed-media";
    process.env.CF_R2_API_TOKEN = "secret-r2-token";
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";

    const productId = new mongoose.Types.ObjectId();
    const imageUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/coffee-hd.webp`;
    const productDoc = {
      _id: productId,
      tenantId,
      name: { ar: "قهوة", en: "Coffee" },
      image: imageUrl,
      basePrice: 30,
      deletedAt: null,
    };

    vi.spyOn(Product, "findOne").mockReturnValue(makeQuery(productDoc) as any);
    vi.spyOn(Product, "findOneAndUpdate").mockResolvedValue({ ...productDoc, deletedAt: new Date() } as any);
    vi.spyOn(Product, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Category, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Offer, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Branding, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app)
      .delete(`/api/dashboard/products/${productId.toString()}`)
      .set("Cookie", authCookie);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(
      `https://api.cloudflare.com/client/v4/accounts/acc123/r2/buckets/waleed-media/objects/tenants/${tenantId.toString()}/products/coffee-hd.webp`,
    );
    expect(calledInit.method).toBe("DELETE");
    expect(calledInit.headers.Authorization).toBe("Bearer secret-r2-token");
  });

  it("keeps the R2 image intact when another active product shares the same image (e.g., duplicated product)", async () => {
    process.env.CF_ACCOUNT_ID = "acc123";
    process.env.CF_R2_BUCKET = "waleed-media";
    process.env.CF_R2_API_TOKEN = "secret-r2-token";
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";

    const productId = new mongoose.Types.ObjectId();
    const imageUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/shared-hd.webp`;
    const productDoc = {
      _id: productId,
      tenantId,
      name: { ar: "بقلاوة", en: "Baklava" },
      image: imageUrl,
      basePrice: 120,
      deletedAt: null,
    };

    vi.spyOn(Product, "findOne").mockReturnValue(makeQuery(productDoc) as any);
    vi.spyOn(Product, "findOneAndUpdate").mockResolvedValue({ ...productDoc, deletedAt: new Date() } as any);
    vi.spyOn(Product, "countDocuments").mockResolvedValue(1 as any);
    vi.spyOn(Category, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Offer, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Branding, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app)
      .delete(`/api/dashboard/products/${productId.toString()}`)
      .set("Cookie", authCookie);

    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes the previous R2 image when a product image is replaced via PATCH", async () => {
    process.env.CF_ACCOUNT_ID = "acc123";
    process.env.CF_R2_BUCKET = "waleed-media";
    process.env.CF_R2_API_TOKEN = "secret-r2-token";
    process.env.CF_R2_PUBLIC_URL = "https://pub-demo.r2.dev";

    const productId = new mongoose.Types.ObjectId();
    const oldImageUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/old.webp`;
    const newImageUrl = `https://pub-demo.r2.dev/tenants/${tenantId.toString()}/products/new.webp`;
    const beforeDoc = {
      _id: productId,
      tenantId,
      name: { ar: "كنافة", en: "Kunafa" },
      image: oldImageUrl,
      basePrice: 90,
      deletedAt: null,
    };

    vi.spyOn(Product, "findOne").mockReturnValue(makeQuery(beforeDoc) as any);
    vi.spyOn(Product, "findOneAndUpdate").mockResolvedValue({ ...beforeDoc, image: newImageUrl } as any);
    vi.spyOn(Product, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Category, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Offer, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(Branding, "countDocuments").mockResolvedValue(0 as any);
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app)
      .patch(`/api/dashboard/products/${productId.toString()}`)
      .set("Cookie", authCookie)
      .send({ image: newImageUrl });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/objects/tenants/" + tenantId.toString() + "/products/old.webp");
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });
});
