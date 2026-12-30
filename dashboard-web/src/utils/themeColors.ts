export interface BrandColorInputs {
  primaryColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const DEFAULT_PRIMARY = "#186462";
const DEFAULT_SECONDARY = "#cd914d";
const DEFAULT_BACKGROUND = "#fbf7ef";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeHex(input: string | null | undefined, fallback: string): string {
  const raw = (input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, r, g, b] = raw;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback.toLowerCase();
}

function hexToRgb(hex: string): RgbColor {
  const clean = normalizeHex(hex, DEFAULT_PRIMARY).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = clamp(weightB, 0, 1);
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const lig = clamp(l, 0, 1);
  if (sat === 0) {
    const v = lig * 255;
    return { r: v, g: v, b: v };
  }
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hue2rgb = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return {
    r: hue2rgb(hue / 360 + 1 / 3) * 255,
    g: hue2rgb(hue / 360) * 255,
    b: hue2rgb(hue / 360 - 1 / 3) * 255,
  };
}

function relativeLuminance(rgb: RgbColor): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

function contrastRatio(a: RgbColor, b: RgbColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function pickContrastColor(bgHex: string, darkInk = "#111616", lightInk = "#ffffff"): string {
  const bg = hexToRgb(bgHex);
  return contrastRatio(bg, hexToRgb(lightInk)) >= contrastRatio(bg, hexToRgb(darkInk)) ? lightInk : darkInk;
}

export interface PreviewPalette {
  brand: string;
  brandDeep: string;
  brandDarker: string;
  brandOn: string;
  gold: string;
  goldLight: string;
  goldLighter: string;
  goldOn: string;
  lightPage: string;
  lightBorder: string;
  lightText: string;
  lightMuted: string;
  darkPage: string;
  darkSurface: string;
  darkSurfaceSoft: string;
  darkBorder: string;
  darkMuted: string;
}

/**
 * Mirrors menu-web/src/themeColors.ts so the Branding Live Preview
 * renders the exact same derived gradients and brand-tinted dark surfaces.
 */
export function derivePreviewPalette(inputs: BrandColorInputs): PreviewPalette {
  const brand = normalizeHex(inputs.primaryColor, DEFAULT_PRIMARY);
  const gold = normalizeHex(inputs.secondaryColor, DEFAULT_SECONDARY);
  const cream = normalizeHex(inputs.backgroundColor, DEFAULT_BACKGROUND);

  const brandHsl = rgbToHsl(hexToRgb(brand));
  const goldHsl = rgbToHsl(hexToRgb(gold));

  const brandDeep = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 1.04, 0, 0.85), clamp(brandHsl.l * 0.66, 0.07, 0.28)),
  );
  const brandDarker = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 1.04, 0, 0.85), clamp(brandHsl.l * 0.48, 0.05, 0.2)),
  );
  const brandOn = pickContrastColor(brand, "#141818", "#ffffff");

  const goldLight = rgbToHex(
    hslToRgb(goldHsl.h, clamp(goldHsl.s * 1.08, 0, 0.82), clamp(Math.max(goldHsl.l + 0.18, 0.72), 0.7, 0.82)),
  );
  const goldLighter = rgbToHex(
    hslToRgb(goldHsl.h, clamp(goldHsl.s * 1.05, 0, 0.82), clamp(Math.max(goldHsl.l + 0.24, 0.78), 0.76, 0.88)),
  );
  const goldOn = pickContrastColor(gold, brandDarker, "#ffffff");

  const darkTintSat = clamp(brandHsl.s * 0.58, 0, 0.38);
  const darkPage = rgbToHex(hslToRgb(brandHsl.h, darkTintSat, 0.082));
  const darkSurface = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.96, 0, 0.35), 0.122));
  const darkSurfaceSoft = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.94, 0, 0.35), 0.158));
  const darkBorder = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.72, 0, 0.26), 0.215));
  const darkMuted = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.34, 0, 0.14), 0.72));

  const lightBorder = mixHex(cream, brandDarker, 0.11);
  const lightText = mixHex("#161a1a", brandDarker, 0.28);
  const lightMuted = mixHex("#4f5655", brandDarker, 0.22);

  return {
    brand,
    brandDeep,
    brandDarker,
    brandOn,
    gold,
    goldLight,
    goldLighter,
    goldOn,
    lightPage: cream,
    lightBorder,
    lightText,
    lightMuted,
    darkPage,
    darkSurface,
    darkSurfaceSoft,
    darkBorder,
    darkMuted,
  };
}
