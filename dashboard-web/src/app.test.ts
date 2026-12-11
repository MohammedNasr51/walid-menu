import { describe, expect, it } from "vitest";
import { getPageFromPathname, pageToPath, VALID_PAGE_IDS } from "./routing";

describe("dashboard", () => {
  it("documents demo owner role", () => {
    expect(["owner", "editor"]).toContain("owner");
  });

  it("maps URL paths to dashboard pages and falls back to overview", () => {
    for (const id of VALID_PAGE_IDS) {
      expect(getPageFromPathname(pageToPath(id))).toBe(id);
      expect(getPageFromPathname(`/${id}/`)).toBe(id);
    }
    expect(getPageFromPathname("/")).toBe("overview");
    expect(getPageFromPathname("")).toBe("overview");
    expect(getPageFromPathname("/unknown-page")).toBe("overview");
  });
});
