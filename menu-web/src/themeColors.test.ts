import { describe, expect, it } from "vitest";
import { contrastRatio, deriveThemeColorTokens, hexToRgb, normalizeHex } from "./themeColors";

describe("deriveThemeColorTokens", () => {
  it("normalizes 3-digit and 6-digit hex inputs with fallbacks", () => {
    expect(normalizeHex("#abc", "#186462")).toBe("#aabbcc");
    expect(normalizeHex("invalid", "#186462")).toBe("#186462");
    expect(normalizeHex("#581316", "#186462")).toBe("#581316");
  });

  it("preserves a deep dark-teal surface for the default Waleed teal palette", () => {
    const tokens = deriveThemeColorTokens({
      primaryColor: "#186462",
      secondaryColor: "#cd914d",
      backgroundColor: "#fbf7ef",
    });

    expect(tokens["--brand"]).toBe("#186462");
    expect(tokens["--gold"]).toBe("#cd914d");
    expect(tokens["--cream"]).toBe("#fbf7ef");

    const darkPage = hexToRgb(tokens["--dark-page"]);
    // Green & blue channels dominate over red for teal
    expect(darkPage.g).toBeGreaterThan(darkPage.r);
    expect(darkPage.b).toBeGreaterThan(darkPage.r);
    // Still a very dark page background
    expect(darkPage.g).toBeLessThan(40);
  });

  it("derives cohesive maroon-tinted dark surfaces and deep maroon gradients when primary is #581316", () => {
    const tokens = deriveThemeColorTokens({
      primaryColor: "#581316",
      secondaryColor: "#cd914d",
      backgroundColor: "#fbf7ef",
    });

    const deep = hexToRgb(tokens["--brand-deep"]);
    const darkPage = hexToRgb(tokens["--dark-page"]);
    const darkSurface = hexToRgb(tokens["--dark-surface"]);

    // Deep brand and dark surfaces are warm burgundy-tinted (red > green/blue), never teal
    expect(deep.r).toBeGreaterThan(deep.g);
    expect(darkPage.r).toBeGreaterThan(darkPage.g);
    expect(darkSurface.r).toBeGreaterThan(darkSurface.g);

    // High contrast between dark text (#f3f5ef) and derived dark page/surface
    expect(contrastRatio(hexToRgb("#f3f5ef"), darkPage)).toBeGreaterThan(12);
    expect(contrastRatio(hexToRgb("#f3f5ef"), darkSurface)).toBeGreaterThan(10);
  });

  it("keeps dark mode legible even when primary is a very bright color", () => {
    const tokens = deriveThemeColorTokens({
      primaryColor: "#f5c542",
      secondaryColor: "#3b82f6",
      backgroundColor: "#ffffff",
    });

    const darkPage = hexToRgb(tokens["--dark-page"]);
    expect(contrastRatio(hexToRgb("#f3f5ef"), darkPage)).toBeGreaterThan(12);
    // Bright primary chooses dark text on brand buttons
    expect(tokens["--brand-on"]).toBe("#141818");
    // Secondary blue produces a lighter blue accent for dark mode
    const goldLight = hexToRgb(tokens["--gold-light"]);
    expect(goldLight.b).toBeGreaterThan(goldLight.r);
    expect(contrastRatio(goldLight, darkPage)).toBeGreaterThan(7);
  });
});
