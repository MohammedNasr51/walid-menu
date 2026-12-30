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

export function hexToRgb(hex: string): RgbColor {
  const clean = normalizeHex(hex, DEFAULT_PRIMARY).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToString({ r, g, b }: RgbColor): string {
  return `${clamp(Math.round(r), 0, 255)}, ${clamp(Math.round(g), 0, 255)}, ${clamp(Math.round(b), 0, 255)}`;
}

export function mixRgb(a: RgbColor, b: RgbColor, weightB: number): RgbColor {
  const w = clamp(weightB, 0, 1);
  return {
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  };
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  return rgbToHex(mixRgb(hexToRgb(hexA), hexToRgb(hexB), weightB));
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

export function relativeLuminance(rgb: RgbColor): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(a: RgbColor, b: RgbColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickContrastColor(bgHex: string, darkInk = "#111616", lightInk = "#ffffff"): string {
  const bg = hexToRgb(bgHex);
  const whiteContrast = contrastRatio(bg, hexToRgb(lightInk));
  const darkContrast = contrastRatio(bg, hexToRgb(darkInk));
  return whiteContrast >= darkContrast ? lightInk : darkInk;
}

/**
 * Derives a complete, harmonious set of CSS variables for both Light Mode
 * and Brand-Tinted Dark Mode from the 3 dashboard seed colors.
 *
 * When given the default Waleed palette (#186462, #cd914d, #fbf7ef), the
 * derived tokens closely preserve the original teal, gold, and dark-teal look.
 */
export function deriveThemeColorTokens(inputs: BrandColorInputs): Record<string, string> {
  const brand = normalizeHex(inputs.primaryColor, DEFAULT_PRIMARY);
  const gold = normalizeHex(inputs.secondaryColor, DEFAULT_SECONDARY);
  const cream = normalizeHex(inputs.backgroundColor, DEFAULT_BACKGROUND);

  const brandRgb = hexToRgb(brand);
  const goldRgb = hexToRgb(gold);
  const brandHsl = rgbToHsl(brandRgb);
  const goldHsl = rgbToHsl(goldRgb);

  // Brand shades (hero gradients, footer, cart FAB, hover & soft tints)
  const brandDeep = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 1.04, 0, 0.85), clamp(brandHsl.l * 0.66, 0.07, 0.28)),
  );
  const brandDarker = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 1.04, 0, 0.85), clamp(brandHsl.l * 0.48, 0.05, 0.2)),
  );
  const brandLight = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 0.96, 0, 0.85), clamp(Math.max(brandHsl.l + 0.08, 0.28), 0.24, 0.52)),
  );
  const brandDarkBtnStart = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 0.98, 0, 0.85), clamp(Math.max(brandHsl.l + 0.04, 0.26), 0.22, 0.44)),
  );
  const brandDarkBtnEnd = rgbToHex(
    hslToRgb(brandHsl.h, clamp(brandHsl.s * 1.02, 0, 0.85), clamp(brandHsl.l * 0.68, 0.1, 0.3)),
  );
  const brandOn = pickContrastColor(brand, "#141818", "#ffffff");
  const brandDeepRgb = hexToRgb(brandDeep);
  const brandDarkerRgb = hexToRgb(brandDarker);

  // Secondary / accent shades (lightened cleanly for dark-mode readability)
  const goldLight = rgbToHex(
    hslToRgb(goldHsl.h, clamp(goldHsl.s * 1.08, 0, 0.82), clamp(Math.max(goldHsl.l + 0.18, 0.72), 0.7, 0.82)),
  );
  const goldLighter = rgbToHex(
    hslToRgb(goldHsl.h, clamp(goldHsl.s * 1.05, 0, 0.82), clamp(Math.max(goldHsl.l + 0.24, 0.78), 0.76, 0.88)),
  );
  const goldDeep = rgbToHex(
    hslToRgb(goldHsl.h, clamp(goldHsl.s * 1.04, 0, 0.85), clamp(goldHsl.l * 0.82, 0.18, 0.55)),
  );
  const goldLightRgb = hexToRgb(goldLight);
  const goldOn = pickContrastColor(gold, brandDarker, "#ffffff");

  // Brand-tinted Dark Mode palette (Option A)
  // Clamp saturation & lightness so any brand color (even bright yellow/cyan) yields a deep, legible dark theme.
  const darkTintSat = clamp(brandHsl.s * 0.58, 0, 0.38);
  const darkPage = rgbToHex(hslToRgb(brandHsl.h, darkTintSat, 0.082));
  const darkSurface = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.96, 0, 0.35), 0.122));
  const darkSurfaceSoft = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.94, 0, 0.35), 0.158));
  const darkSurfaceHover = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.98, 0, 0.38), 0.198));
  const darkBorder = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.72, 0, 0.26), 0.215));
  const darkBorderStrong = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.78, 0, 0.28), 0.275));
  const darkMuted = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.34, 0, 0.14), 0.72));
  const darkSubtle = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.34, 0, 0.14), 0.61));
  const darkTagText = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.9, 0, 0.4), 0.82));
  const darkSkeletonBase = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.88, 0, 0.34), 0.152));
  const darkSkeletonShine = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.88, 0, 0.34), 0.218));
  const darkScrollThumb = rgbToHex(hslToRgb(brandHsl.h, clamp(darkTintSat * 0.95, 0, 0.38), 0.27));
  const darkPageRgb = hexToRgb(darkPage);
  const darkSurfaceRgb = hexToRgb(darkSurface);

  // Light Mode harmonized surfaces & ink
  const lightSurfaceSoft = mixHex(cream, brand, 0.065);
  const lightTrack = mixHex(cream, brandDarker, 0.055);
  const lightBorder = mixHex(cream, brandDarker, 0.11);
  const lightText = mixHex("#161a1a", brandDarker, 0.28);
  const lightMuted = mixHex("#4f5655", brandDarker, 0.22);
  const lightSubtle = mixHex("#575f5e", brandDarker, 0.18);
  const lightSkeletonBase = mixHex(cream, "#000000", 0.065);
  const lightSkeletonShine = mixHex(cream, "#ffffff", 0.55);

  return {
    "--brand": brand,
    "--brand-deep": brandDeep,
    "--brand-darker": brandDarker,
    "--brand-light": brandLight,
    "--brand-dark-btn-start": brandDarkBtnStart,
    "--brand-dark-btn-end": brandDarkBtnEnd,
    "--brand-on": brandOn,
    "--brand-rgb": rgbToString(brandRgb),
    "--brand-deep-rgb": rgbToString(brandDeepRgb),
    "--brand-darker-rgb": rgbToString(brandDarkerRgb),

    "--gold": gold,
    "--gold-light": goldLight,
    "--gold-lighter": goldLighter,
    "--gold-deep": goldDeep,
    "--gold-on": goldOn,
    "--gold-rgb": rgbToString(goldRgb),
    "--gold-light-rgb": rgbToString(goldLightRgb),

    "--cream": cream,
    "--light-page": cream,
    "--light-surface-soft": lightSurfaceSoft,
    "--light-track": lightTrack,
    "--light-border": lightBorder,
    "--light-text": lightText,
    "--light-muted": lightMuted,
    "--light-subtle": lightSubtle,
    "--light-skeleton-base": lightSkeletonBase,
    "--light-skeleton-shine": lightSkeletonShine,

    "--dark-page": darkPage,
    "--dark-page-rgb": rgbToString(darkPageRgb),
    "--dark-surface": darkSurface,
    "--dark-surface-rgb": rgbToString(darkSurfaceRgb),
    "--dark-surface-soft": darkSurfaceSoft,
    "--dark-surface-hover": darkSurfaceHover,
    "--dark-border": darkBorder,
    "--dark-border-strong": darkBorderStrong,
    "--dark-muted": darkMuted,
    "--dark-subtle": darkSubtle,
    "--dark-tag-text": darkTagText,
    "--dark-skeleton-base": darkSkeletonBase,
    "--dark-skeleton-shine": darkSkeletonShine,
    "--dark-scroll-thumb": darkScrollThumb,
  };
}
