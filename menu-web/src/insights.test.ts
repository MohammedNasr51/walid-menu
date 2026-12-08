import { afterEach, describe, expect, it, vi } from "vitest";
import { recordMenuEvent, submitFeedback } from "./insights";
import { getTenantSlug } from "./utils";

afterEach(() => vi.unstubAllGlobals());

describe("public insights requests", () => {
  it("resolves tenant slug from pathname and falls back to waleed-eltantawy", () => {
    expect(getTenantSlug("/")).toBe("waleed-eltantawy");
    expect(getTenantSlug("")).toBe("waleed-eltantawy");
    expect(getTenantSlug("/other-cafe")).toBe("other-cafe");
    expect(getTenantSlug("/Other-Cafe/menu")).toBe("other-cafe");
    expect(getTenantSlug("/invalid slug!")).toBe("waleed-eltantawy");
  });

  it("sends product events without holding up the menu when tracking fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(recordMenuEvent("product_view", "ar", "product-1")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/public/waleed-eltantawy/events"), expect.objectContaining({
      method: "POST", keepalive: true,
      body: JSON.stringify({ type: "product_view", productId: "product-1", locale: "ar" }),
    }));
  });

  it("keeps feedback private by default, sends explicit publication consent, and reports a failed response", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false });
    vi.stubGlobal("fetch", fetchMock);
    await submitFeedback("better", "en", "Easy to use");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/public/waleed-eltantawy/feedback"), expect.objectContaining({
      method: "POST", body: JSON.stringify({ rating: "better", comment: "Easy to use", locale: "en", allowPublicReview: false }),
    }));
    await submitFeedback("better", "en", "Excellent", { name: "Private name", phone: "01012345678" }, true);
    expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining("/public/waleed-eltantawy/feedback"), expect.objectContaining({
      body: JSON.stringify({ rating: "better", comment: "Excellent", locale: "en", allowPublicReview: true, name: "Private name", phone: "01012345678" }),
    }));
    await expect(submitFeedback("same", "ar", "")).rejects.toThrow();
  });
});
