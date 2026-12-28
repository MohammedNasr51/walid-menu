export type ParsedImportSize = {
  labelAr: string;
  labelEn: string;
  price: number;
};

export type ParsedImportItem = {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  basePrice: number;
  salesUnit: "piece" | "kg";
  sizes?: ParsedImportSize[];
  needsPriceReview?: boolean;
};

export type ParsedImportCategory = {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  items: ParsedImportItem[];
};

export type ParsedMenuResult = {
  format: "text" | "csv";
  categories: ParsedImportCategory[];
  skippedLines: string[];
};

const ARABIC_INDIC_MAP: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

const DIGIT_RE = /[٠-٩۰-۹]/g;
const SEPARATOR_LINE_RE = /^[-–—_=~*•·\s]{3,}$/;
const CATEGORY_SUFFIX_RE = /[:\-–—]+\s*$/;
const PAREN_PRICE_RE = /\(\s*(\d+(?:\.\d{1,2})?)\s*(?:ج\.?م\.?|جنيه|egp|le)?\s*\)/gi;
const QUOTED_PRICE_RE = /["“”«»]\s*(\d+(?:\.\d{1,2})?)\s*["“”«»]/g;
const TRAILING_PRICE_RE = /(?:^|[\s\-–—:|])(\d+(?:\.\d{1,2})?)\s*(?:ج\.?م\.?|جنيه|egp|le)?\s*$/i;
const LEADING_PRICE_RE = /^\s*\(\s*(\d+(?:\.\d{1,2})?)\s*\)\s*/;
const QUOTED_DESC_RE = /["“”«]([^"“”«»]{2,})["“”»«]/g;
const SINGLE_DOUBLE_RE = /\b(single|double|سنجل|دبل)\b/i;
const NOTE_PAREN_RE = /^\(([^()]{4,})\)$/;
const SIZE_TOKEN_PAIR_RE = /(صغير|وسط|كبير|سنجل|دبل|small|medium|large|single|double|xxl|xl|xs|[sml])\s*[:\-–—]?\s*\(?\s*(\d+(?:\.\d{1,2})?)\s*\)?|\(\s*(\d+(?:\.\d{1,2})?)\s*\)\s*(صغير|وسط|كبير|سنجل|دبل|small|medium|large|single|double|xxl|xl|xs|[sml])\b/gi;

const SIZE_LABELS: Record<string, { ar: string; en: string }> = {
  single: { ar: "سنجل", en: "Single" },
  سنجل: { ar: "سنجل", en: "Single" },
  double: { ar: "دبل", en: "Double" },
  دبل: { ar: "دبل", en: "Double" },
  small: { ar: "صغير", en: "Small" },
  s: { ar: "صغير", en: "Small" },
  صغير: { ar: "صغير", en: "Small" },
  medium: { ar: "وسط", en: "Medium" },
  m: { ar: "وسط", en: "Medium" },
  وسط: { ar: "وسط", en: "Medium" },
  large: { ar: "كبير", en: "Large" },
  l: { ar: "كبير", en: "Large" },
  كبير: { ar: "كبير", en: "Large" },
  xl: { ar: "XL", en: "XL" },
  xxl: { ar: "XXL", en: "XXL" },
  xs: { ar: "XS", en: "XS" },
};

function extractNamedSizes(line: string): { sizes: ParsedImportSize[]; withoutSizes: string } {
  const sizes: ParsedImportSize[] = [];
  const seen = new Set<string>();
  const matches = Array.from(line.matchAll(SIZE_TOKEN_PAIR_RE));
  if (matches.length < 2) return { sizes: [], withoutSizes: line };

  let remainder = line;
  for (const match of matches) {
    const rawLabel = (match[1] || match[4] || "").trim().toLowerCase();
    const rawPrice = match[2] || match[3] || "";
    const price = Number.parseFloat(rawPrice);
    if (!rawLabel || !Number.isFinite(price)) continue;
    const mapped = SIZE_LABELS[rawLabel] ?? { ar: rawLabel, en: rawLabel };
    if (seen.has(mapped.ar)) continue;
    seen.add(mapped.ar);
    sizes.push({ labelAr: mapped.ar, labelEn: mapped.en, price });
    remainder = remainder.replace(match[0], " ");
  }

  if (sizes.length < 2) return { sizes: [], withoutSizes: line };
  sizes.sort((a, b) => a.price - b.price);
  return { sizes, withoutSizes: cleanText(remainder) };
}

function parseCsvSizesCell(rawCell: string): ParsedImportSize[] {
  if (!rawCell.trim()) return [];
  const parts = rawCell.split(/[|؛;]/).map((p) => p.trim()).filter(Boolean);
  const sizes: ParsedImportSize[] = [];
  for (const part of parts) {
    const match = part.match(/^([^:=]+)[:=]\s*(\d+(?:\.\d{1,2})?)$/);
    if (!match) continue;
    const label = cleanText(match[1]);
    const price = Number.parseFloat(match[2]);
    if (!label || !Number.isFinite(price)) continue;
    const mapped = SIZE_LABELS[label.toLowerCase()];
    sizes.push({
      labelAr: mapped ? mapped.ar : label,
      labelEn: mapped ? mapped.en : label,
      price,
    });
  }
  sizes.sort((a, b) => a.price - b.price);
  return sizes;
}

let uidCounter = 0;
function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${uidCounter}`;
}

export function normalizeDigits(input: string): string {
  return input.replace(DIGIT_RE, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
}

function cleanText(input: string): string {
  return input
    .replace(/\uFEFF/g, "")
    .replace(/[\u200E\u200F\u202A-\u202E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanItemName(raw: string): string {
  return cleanText(raw)
    .replace(/^[\s\-–—•·*:,]+/, "")
    .replace(/[\s\-–—•·*:,]+$/, "")
    .replace(/["“”«»]/g, "")
    .trim();
}

function extractPrices(line: string): { prices: number[]; withoutPrices: string } {
  const prices: number[] = [];
  let rest = line;

  // 1. Parenthesized prices: (60), ( 45 )
  rest = rest.replace(PAREN_PRICE_RE, (_match, num: string) => {
    const val = Number.parseFloat(num);
    if (Number.isFinite(val)) prices.push(val);
    return " ";
  });

  // 2. Quoted numeric prices: " 45 "
  rest = rest.replace(QUOTED_PRICE_RE, (_match, num: string) => {
    const val = Number.parseFloat(num);
    if (Number.isFinite(val)) prices.push(val);
    return " ";
  });

  // 3. Leading parenthesized price already handled above; check trailing bare number
  if (prices.length === 0) {
    const trailing = rest.match(TRAILING_PRICE_RE);
    if (trailing) {
      const val = Number.parseFloat(trailing[1]);
      const candidateName = rest.slice(0, trailing.index).trim();
      if (Number.isFinite(val) && candidateName.length >= 2) {
        prices.push(val);
        rest = candidateName;
      }
    }
  }

  // 4. Leading bare price fallback
  if (prices.length === 0) {
    const leading = rest.match(LEADING_PRICE_RE);
    if (leading) {
      const val = Number.parseFloat(leading[1]);
      if (Number.isFinite(val)) {
        prices.push(val);
        rest = rest.slice(leading[0].length);
      }
    }
  }

  return { prices, withoutPrices: cleanText(rest) };
}

function extractDescription(text: string): { description: string; remainder: string } {
  const parts: string[] = [];
  const remainder = text.replace(QUOTED_DESC_RE, (_match, inner: string) => {
    const cleaned = cleanText(inner);
    if (cleaned && !/^\d+(?:\.\d+)?$/.test(cleaned)) {
      parts.push(cleaned);
    }
    return " ";
  });
  return {
    description: parts.join(" · "),
    remainder: cleanText(remainder),
  };
}

function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

function looksLikeCsv(raw: string, fileName?: string): boolean {
  if (fileName && /\.csv$/i.test(fileName)) return true;
  const firstLine = raw.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  if (!firstLine.includes(",")) return false;
  const cells = firstLine.split(",").map((c) => c.trim().toLowerCase());
  const headerKeywords = ["category", "name", "price", "القسم", "الاسم", "المنتج", "السعر"];
  return cells.length >= 3 && cells.some((c) => headerKeywords.some((k) => c.includes(k)));
}

function parseCsvMenu(raw: string): ParsedMenuResult {
  const rows = parseCsvRows(normalizeDigits(raw));
  if (rows.length === 0) {
    return { format: "csv", categories: [], skippedLines: [] };
  }

  const header = rows[0].map((c) => c.toLowerCase());
  const findCol = (patterns: string[], fallback: number) => {
    const idx = header.findIndex((h) => patterns.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };

  const hasHeader = header.some((h) =>
    ["category", "name", "price", "القسم", "الاسم", "المنتج", "السعر"].some((k) => h.includes(k)),
  );

  const catCol = hasHeader ? findCol(["category", "القسم", "فئة"], 0) : 0;
  const nameArCol = hasHeader ? findCol(["name_ar", "الاسم بالعربي", "الاسم", "المنتج", "name"], 1) : 1;
  const nameEnCol = hasHeader ? findCol(["name_en", "الاسم بالإنجليزي", "english", "en"], -1) : -1;
  const priceCol = hasHeader ? findCol(["price", "السعر"], 2) : 2;
  const descCol = hasHeader ? findCol(["description", "desc", "الوصف", "المكونات"], 3) : 3;
  const sizesCol = hasHeader ? findCol(["sizes", "size", "الأحجام", "الاحجام", "أحجام"], -1) : -1;
  const unitCol = hasHeader ? findCol(["unit", "الوحدة"], -1) : -1;

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const categoryMap = new Map<string, ParsedImportCategory>();
  const skippedLines: string[] = [];

  for (const cols of dataRows) {
    const catName = cleanText(cols[catCol] || "") || "عام";
    const nameAr = cleanItemName(cols[nameArCol] || "");
    if (!nameAr) {
      skippedLines.push(cols.join(", "));
      continue;
    }

    const nameEn = nameEnCol >= 0 ? cleanItemName(cols[nameEnCol] || "") : "";
    const rawPrice = cleanText(cols[priceCol] || "").replace(/[^\d.]/g, "");
    const parsedPrice = Number.parseFloat(rawPrice);
    const hasValidPrice = Number.isFinite(parsedPrice) && parsedPrice > 0;
    const descriptionAr = descCol >= 0 ? cleanText(cols[descCol] || "") : "";
    const parsedSizes = sizesCol >= 0 ? parseCsvSizesCell(cols[sizesCol] || "") : [];
    const unitRaw = unitCol >= 0 ? cleanText(cols[unitCol] || "").toLowerCase() : "";
    const salesUnit: "piece" | "kg" = unitRaw === "kg" || unitRaw === "كيلو" ? "kg" : "piece";

    const effectivePrice = parsedSizes.length > 0 ? parsedSizes[0].price : hasValidPrice ? parsedPrice : 0;
    const priceValid = effectivePrice > 0;

    let cat = categoryMap.get(catName);
    if (!cat) {
      cat = {
        id: nextId("cat"),
        nameAr: catName,
        nameEn: "",
        descriptionAr: "",
        items: [],
      };
      categoryMap.set(catName, cat);
    }

    cat.items.push({
      id: nextId("item"),
      nameAr,
      nameEn,
      descriptionAr,
      basePrice: effectivePrice,
      salesUnit,
      sizes: parsedSizes.length > 0 ? parsedSizes : undefined,
      needsPriceReview: !priceValid,
    });
  }

  return {
    format: "csv",
    categories: Array.from(categoryMap.values()),
    skippedLines,
  };
}

function parseFreeTextMenu(raw: string): ParsedMenuResult {
  const normalized = normalizeDigits(raw).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");

  const categories: ParsedImportCategory[] = [];
  const skippedLines: string[] = [];
  let currentCategory: ParsedImportCategory | null = null;

  const ensureCategory = (nameAr: string): ParsedImportCategory => {
    const cleaned = cleanText(nameAr).replace(CATEGORY_SUFFIX_RE, "").trim();
    const existing = categories.find((c) => c.nameAr === cleaned);
    if (existing) {
      return existing;
    }
    const created: ParsedImportCategory = {
      id: nextId("cat"),
      nameAr: cleaned || "أصناف عامة",
      nameEn: "",
      descriptionAr: "",
      items: [],
    };
    categories.push(created);
    return created;
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = cleanText(rawLines[i]);
    if (!line || SEPARATOR_LINE_RE.test(line)) continue;

    const upcomingNonEmpty: string[] = [];
    for (let j = i + 1; j < rawLines.length && upcomingNonEmpty.length < 2; j += 1) {
      const candidate = cleanText(rawLines[j]);
      if (candidate) upcomingNonEmpty.push(candidate);
    }
    const nextNonEmpty = upcomingNonEmpty[0] ?? "";
    const secondNextNonEmpty = upcomingNonEmpty[1] ?? "";

    const prevBlank = i === 0 || cleanText(rawLines[i - 1]) === "";

    // Category-level parenthesized note right under header: e.g. (تقدم بدون سكر...)
    if (currentCategory && currentCategory.items.length === 0 && NOTE_PAREN_RE.test(line)) {
      const note = line.slice(1, -1).trim();
      if (note && !/^\d+(?:\.\d+)?$/.test(note)) {
        currentCategory.descriptionAr = currentCategory.descriptionAr
          ? `${currentCategory.descriptionAr} · ${note}`
          : note;
        continue;
      }
    }

    const { prices, withoutPrices } = extractPrices(line);

    // Explicit category heading: followed by separator line (--- / ———), or note + separator, or ends with ":-" / ":", or short heading after blank line with no price
    const followedBySeparator =
      SEPARATOR_LINE_RE.test(nextNonEmpty) ||
      (NOTE_PAREN_RE.test(nextNonEmpty) && SEPARATOR_LINE_RE.test(secondNextNonEmpty));
    const hasCategorySuffix = /:-$|:$/.test(line);
    const looksLikeStandaloneHeading =
      prices.length === 0 &&
      !NOTE_PAREN_RE.test(line) &&
      !line.includes('"') &&
      !line.includes("”") &&
      line.length <= 42 &&
      (followedBySeparator ||
        hasCategorySuffix ||
        (prevBlank && nextNonEmpty.length > 0 && extractPrices(nextNonEmpty).prices.length > 0));

    if (looksLikeStandaloneHeading) {
      currentCategory = ensureCategory(line);
      continue;
    }

    // Handle multi-line quoted continuation (only when this line closes an unclosed quote from the previous line)
    const quoteCount = (line.match(/["“”]/g) ?? []).length;
    if (prices.length === 0 && currentCategory && currentCategory.items.length > 0 && quoteCount === 1 && !prevBlank) {
      const prevItem = currentCategory.items[currentCategory.items.length - 1];
      const extraText = cleanText(line.replace(/["“”«»]/g, ""));
      if (extraText) {
        prevItem.descriptionAr = prevItem.descriptionAr
          ? `${prevItem.descriptionAr} - ${extraText}`
          : extraText;
      }
      continue;
    }

    // Skip standalone roast notes like (فاتح -وسط-غامق) after items
    if (prices.length === 0 && NOTE_PAREN_RE.test(line)) {
      if (currentCategory && currentCategory.items.length > 0) {
        const note = line.slice(1, -1).trim();
        for (const item of currentCategory.items) {
          if (!item.descriptionAr) item.descriptionAr = note;
        }
      }
      continue;
    }

    const cat: ParsedImportCategory = currentCategory ?? ensureCategory("أصناف عامة");
    currentCategory = cat;

    // Detect multi-size lines first: e.g. "كولومبي single (35) (40) double" or "بيتزا صغير (80) وسط (110) كبير (140)"
    const { sizes: namedSizes, withoutSizes } = extractNamedSizes(line);
    if (namedSizes.length >= 2) {
      const { description: sizeDesc, remainder: sizeRem } = extractDescription(withoutSizes);
      const sizeItemName = cleanItemName(sizeRem);
      if (sizeItemName) {
        cat.items.push({
          id: nextId("item"),
          nameAr: sizeItemName,
          nameEn: "",
          descriptionAr: sizeDesc,
          basePrice: namedSizes[0].price,
          salesUnit: "piece",
          sizes: namedSizes,
        });
        continue;
      }
    }

    const { description, remainder } = extractDescription(withoutPrices);
    const itemName = cleanItemName(remainder);

    if (!itemName) {
      skippedLines.push(line);
      continue;
    }

    // Fallback for Single/Double lines with 2 prices where labels weren't adjacent
    if (prices.length >= 2 && SINGLE_DOUBLE_RE.test(line)) {
      const cleanBase = cleanItemName(itemName.replace(/\b(single|double|سنجل|دبل)\b/gi, ""));
      const sorted = [...prices].sort((a, b) => a - b);
      cat.items.push({
        id: nextId("item"),
        nameAr: cleanBase || itemName,
        nameEn: "",
        descriptionAr: description,
        basePrice: sorted[0],
        salesUnit: "piece",
        sizes: [
          { labelAr: "سنجل", labelEn: "Single", price: sorted[0] },
          { labelAr: "دبل", labelEn: "Double", price: sorted[1] },
        ],
      });
      continue;
    }

    cat.items.push({
      id: nextId("item"),
      nameAr: itemName,
      nameEn: "",
      descriptionAr: description,
      basePrice: prices[0] ?? 0,
      salesUnit: "piece",
      needsPriceReview: prices.length === 0,
    });
  }

  return {
    format: "text",
    categories: categories.filter((c) => c.items.length > 0),
    skippedLines,
  };
}

export function parseMenuImport(raw: string, fileName?: string): ParsedMenuResult {
  if (!raw || !raw.trim()) {
    return { format: "text", categories: [], skippedLines: [] };
  }
  if (looksLikeCsv(raw, fileName)) {
    return parseCsvMenu(raw);
  }
  return parseFreeTextMenu(raw);
}

export function buildSampleCsvTemplate(): string {
  const header = "القسم,الاسم,السعر,الوصف,الأحجام,الاسم بالإنجليزي";
  const rows = [
    'مشروبات ساخنة,شاي كرك,50,"شاي كرك بالحليب المبخر والهيل","",Karak Tea',
    'القهوة,قهوة تركي سادة,35,"قهوة تركي أصيلة","سنجل:35 | دبل:40",Turkish Coffee',
    'وافل,وافل نوتيلا,100,"وافل مقرمش بشوكولاتة النوتيلا","",Nutella Waffle',
  ];
  return `\uFEFF${header}\n${rows.join("\n")}\n`;
}

export function buildSampleTextTemplate(): string {
  return [
    "مشروبات ساخنة",
    "——————",
    "شاي أحمد «كلاسيك - أخضر - فواكه» (25)",
    "شاي كرك (50)",
    "قهوة تركي سادة سنجل (35) دبل (40)",
    "",
    "قهوة باردة",
    "——————",
    "(تقدم بدون سكر ويضاف السكر حسب الرغبة)",
    "آيس سبانش لاتيه (100)",
    "آيس كراميل ميكاتو (95)",
    "",
    "وافل",
    "——————",
    'وافل نوتيلا "وافل طازج بشوكولاتة النوتيلا" (100)',
    "وافل فستق ولوتس (150)",
  ].join("\n");
}
