import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../api/client";
import { enterDemoMode, exitDemoMode, isDemoMode, resetDemoData } from "./demoSandbox";
import type { AuditLogEntry, CustomRole, FeedbackData, ResourceItem, StaffUser } from "../types";

describe("Interactive Demo Sandbox mode", () => {
  afterEach(() => {
    exitDemoMode();
    vi.restoreAllMocks();
  });

  it("activates, simulates all CRUD operations in memory without calling fetch, and resets cleanly", async () => {
    expect(isDemoMode()).toBe(false);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    enterDemoMode();
    expect(isDemoMode()).toBe(true);

    // Session & overview
    const me = await apiRequest<{ user: { role: string; isSuperAdmin: boolean } }>("/auth/me");
    expect(me.user.role).toBe("super-admin");
    expect(me.user.isSuperAdmin).toBe(true);

    // Create product
    const initialProducts = await apiRequest<ResourceItem[]>("/dashboard/products");
    const createdProduct = await apiRequest<ResourceItem>("/dashboard/products", {
      method: "POST",
      body: JSON.stringify({
        categoryId: "demo-cat-1",
        name: { ar: "كنافة نوتيلا", en: "Nutella Kunafa" },
        basePrice: 195,
      }),
    });
    expect(createdProduct.name?.ar).toBe("كنافة نوتيلا");
    const afterProducts = await apiRequest<ResourceItem[]>("/dashboard/products");
    expect(afterProducts.length).toBe(initialProducts.length + 1);

    // Create role & assign to staff
    const createdRole = await apiRequest<{ role: CustomRole }>("/dashboard/roles", {
      method: "POST",
      body: JSON.stringify({
        name: "مشرف تجريبي",
        permissions: { orders: "edit", products: "view" },
      }),
    });
    expect(createdRole.role.name).toBe("مشرف تجريبي");

    const createdStaff = await apiRequest<{ user: StaffUser; temporaryPassword: string }>("/dashboard/staff", {
      method: "POST",
      body: JSON.stringify({
        name: "موظف تجريبي",
        email: "new-staff@demo.test",
        roleId: createdRole.role._id,
      }),
    });
    expect(createdStaff.user.customRoleName).toBe("مشرف تجريبي");
    expect(createdStaff.temporaryPassword).toBeTruthy();

    // Confirm an order
    const confirmedOrder = await apiRequest<{ status: string }>("/dashboard/orders/demo-ord-1/status", {
      method: "PATCH",
      body: JSON.stringify({ status: "confirmed" }),
    });
    expect(confirmedOrder.status).toBe("confirmed");

    // Verify simulated actions appear in audit logs
    const logsRes = await apiRequest<{ logs: AuditLogEntry[] }>("/dashboard/audit-logs?limit=10");
    expect(logsRes.logs.some((l) => l.entity === "product" && l.summary.includes("كنافة نوتيلا"))).toBe(true);
    expect(logsRes.logs.some((l) => l.entity === "order" && l.action === "status_change")).toBe(true);

    // Reset restores initial data
    resetDemoData();
    const resetProducts = await apiRequest<ResourceItem[]>("/dashboard/products");
    expect(resetProducts.length).toBe(initialProducts.length);

    // Never touched network fetch
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps private demo feedback out of the public approval flow", async () => {
    enterDemoMode();
    const feedback = await apiRequest<FeedbackData>("/dashboard/feedback");
    expect(feedback.recentComments.find((entry) => entry._id === "demo-fb-1")?.allowPublicReview).toBe(false);
    expect(feedback.recentComments.find((entry) => entry._id === "demo-fb-2")?.allowPublicReview).toBe(true);

    await expect(apiRequest("/dashboard/feedback/demo-fb-1/approval", {
      method: "PATCH",
      body: JSON.stringify({ approved: true }),
    })).rejects.toThrow(/consent/i);

    const approval = await apiRequest<{ approvedForPublic: boolean }>("/dashboard/feedback/demo-fb-2/approval", {
      method: "PATCH",
      body: JSON.stringify({ approved: true }),
    });
    expect(approval.approvedForPublic).toBe(true);
  });
});
