import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.ts";
import { env } from "../src/config.ts";
import {
  AuditLog,
  Order,
  Product,
  Tenant,
  User,
} from "../src/models.ts";
import {
  buildClosedOrderMessage,
  evaluateWorkingHours,
  validateWorkingHoursInput,
} from "../src/working-hours.ts";

const makeQuery = <T>(value: T) => ({
  sort: vi.fn().mockReturnThis(),
  lean: vi.fn().mockResolvedValue(value),
});

describe("Working hours evaluation & validation", () => {
  it("treats ordering as open when working hours are disabled", () => {
    const status = evaluateWorkingHours(
      { enabled: false, timezone: "UTC", openTime: "09:00", closeTime: "17:00", days: [] },
      new Date("2026-12-06T03:00:00Z"),
    );
    expect(status.isOpen).toBe(true);
  });

  it("handles same-day working hours accurately", () => {
    const config = {
      enabled: true,
      timezone: "UTC",
      openTime: "09:00",
      closeTime: "22:00",
      days: [0, 1, 2, 3, 4, 5, 6],
    };

    // 08:59 UTC -> closed, opens today
    const beforeOpen = evaluateWorkingHours(config, new Date("2026-12-06T08:59:00Z"));
    expect(beforeOpen.isOpen).toBe(false);
    expect(beforeOpen.opensToday).toBe(true);
    expect(beforeOpen.opensTomorrow).toBe(false);

    // 09:00 UTC -> open
    expect(evaluateWorkingHours(config, new Date("2026-12-06T09:00:00Z")).isOpen).toBe(true);
    // 21:59 UTC -> open
    expect(evaluateWorkingHours(config, new Date("2026-12-06T21:59:00Z")).isOpen).toBe(true);

    // 22:00 UTC -> closed, opens tomorrow
    const atClose = evaluateWorkingHours(config, new Date("2026-12-06T22:00:00Z"));
    expect(atClose.isOpen).toBe(false);
    expect(atClose.opensTomorrow).toBe(true);
  });

  it("handles overnight cafe shifts (e.g., 10:00 -> 02:00)", () => {
    // 2026-12-06 is Sunday (0), 2026-12-07 is Monday (1)
    const config = {
      enabled: true,
      timezone: "UTC",
      openTime: "10:00",
      closeTime: "02:00",
      days: [0, 1, 2, 3, 4, 6], // Friday (5) closed
    };

    // Sunday 23:30 UTC -> open
    expect(evaluateWorkingHours(config, new Date("2026-12-06T23:30:00Z")).isOpen).toBe(true);
    // Monday 01:30 UTC -> still open from Sunday's shift
    expect(evaluateWorkingHours(config, new Date("2026-12-07T01:30:00Z")).isOpen).toBe(true);
    // Monday 02:00 UTC -> closed
    expect(evaluateWorkingHours(config, new Date("2026-12-07T02:00:00Z")).isOpen).toBe(false);
    // Saturday (6) 01:30 UTC -> closed because Friday (5) was closed!
    expect(evaluateWorkingHours(config, new Date("2026-12-05T01:30:00Z")).isOpen).toBe(false);
  });

  it("rejects invalid working hours configurations", () => {
    expect(
      validateWorkingHoursInput({ enabled: true, openTime: "10:00", closeTime: "10:00", days: [0] }).ok,
    ).toBe(false);
    expect(
      validateWorkingHoursInput({ enabled: true, openTime: "09:00", closeTime: "22:00", days: [] }).ok,
    ).toBe(false);
    expect(
      validateWorkingHoursInput({ enabled: true, timezone: "Not/A_Zone", openTime: "09:00", closeTime: "22:00", days: [1] }).ok,
    ).toBe(false);
  });

  it("formats polite bilingual closed messages", () => {
    const status = evaluateWorkingHours(
      { enabled: true, timezone: "UTC", openTime: "09:00", closeTime: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
      new Date("2026-12-06T03:00:00Z"),
    );
    expect(buildClosedOrderMessage(status, "ar")).toContain("9:00 ص");
    expect(buildClosedOrderMessage(status, "en")).toContain("9:00 AM");
  });
});

describe("Working hours API enforcement", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  let tenantDoc: Record<string, any>;
  let ownerCookie: string;

  beforeEach(() => {
    tenantDoc = {
      _id: tenantId,
      name: { ar: "كافيه وليد", en: "Waleed Cafe" },
      slug: "waleed-eltantawy",
      status: "active",
      orderingWhatsapp: "201280001553",
      workingHours: {
        enabled: true,
        timezone: "UTC",
        openTime: "09:00",
        closeTime: "17:00",
        days: [0, 1, 2, 3, 4, 5, 6],
      },
    };
    ownerCookie = `menu_session=${jwt.sign({ sub: ownerId.toString() }, env.jwtSecret)}`;

    vi.spyOn(User, "findById").mockReturnValue(
      makeQuery({ _id: ownerId, tenantId, name: "Owner", email: "o@e.com", role: "owner" }) as any,
    );
    vi.spyOn(Tenant, "findById").mockReturnValue(makeQuery(tenantDoc) as any);
    vi.spyOn(Tenant, "findOne").mockImplementation(((q: Record<string, any>) => {
      if (q.slug === tenantDoc.slug) return makeQuery({ ...tenantDoc }) as any;
      return makeQuery(null) as any;
    }) as any);
    vi.spyOn(Tenant, "findOneAndUpdate").mockImplementation(((_filter: any, update: any) => {
      tenantDoc = { ...tenantDoc, ...(update.$set ?? {}) };
      return makeQuery({ ...tenantDoc }) as any;
    }) as any);
    vi.spyOn(Order, "findOne").mockReturnValue(makeQuery(null) as any);
    vi.spyOn(Product, "find").mockReturnValue(
      makeQuery([
        {
          _id: productId,
          tenantId,
          name: { ar: "لاتيه", en: "Latte" },
          basePrice: 65,
          salesUnit: "piece",
          available: true,
          variantGroups: [],
          extraGroups: [],
        },
      ]) as any,
    );
    vi.spyOn(AuditLog, "create").mockResolvedValue({} as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("allows saving workingHours including custom banner & cart messages via PATCH /api/dashboard/ordering-settings", async () => {
    const res = await request(app)
      .patch("/api/dashboard/ordering-settings")
      .set("Cookie", ownerCookie)
      .send({
        workingHours: {
          enabled: true,
          timezone: "Africa/Cairo",
          openTime: "10:00",
          closeTime: "02:00",
          days: [0, 1, 2, 3, 4, 6],
          bannerTitle: { ar: "نعود قريبًا بحلويات طازجة!", en: "Back soon with fresh treats!" },
          bannerMessage: { ar: "جهّز سلتك الآن وسنستقبل طلبك فور الفتح.", en: "Fill your cart now!" },
          cartMessage: { ar: "فريق التوصيل في استراحة قصيرة الآن.", en: "Delivery is on a short break." },
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.workingHours).toEqual({
      enabled: true,
      timezone: "Africa/Cairo",
      openTime: "10:00",
      closeTime: "02:00",
      days: [0, 1, 2, 3, 4, 6],
      bannerTitle: { ar: "نعود قريبًا بحلويات طازجة!", en: "Back soon with fresh treats!" },
      bannerMessage: { ar: "جهّز سلتك الآن وسنستقبل طلبك فور الفتح.", en: "Fill your cart now!" },
      cartMessage: { ar: "فريق التوصيل في استراحة قصيرة الآن.", en: "Delivery is on a short break." },
    });
  });

  it("blocks POST /api/public/:slug/orders with 403 OUTSIDE_WORKING_HOURS when closed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T20:00:00Z")); // 20:00 UTC > 17:00 UTC close

    const res = await request(app)
      .post("/api/public/waleed-eltantawy/orders")
      .send({
        attemptId: "closed-attempt-1",
        locale: "ar",
        items: [{ productId: productId.toString(), quantity: 1, choices: [], note: "" }],
      });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("OUTSIDE_WORKING_HOURS");
    expect(res.body.message).toContain("9:00 ص");
  });
});
