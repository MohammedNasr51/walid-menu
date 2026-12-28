import { describe, expect, it } from "vitest";
import { buildSampleCsvTemplate, buildSampleTextTemplate, parseMenuImport } from "./menuTextParser";

describe("parseMenuImport", () => {
  it("parses Arabic free-text menus with Arabic-Indic digits, separators, notes, and quoted descriptions", () => {
    const raw = `
قهوه بارده Ice Coffe
(تقدم بدون سكر ويضاف السكر حسب الرغبه)
---
كريم بورليه ايس لاتيه (١٠٠)
ايس كوكيز آند كريم لاتيه (١١٠)

كوكتيلات
————
فياجرا " افوكادو - كيوي - بلح - عسل - مكسرات" (١٨٠)
الكينج " افوكادو - موز - خوخ - مانجو - مكسرات " (١٦٠)
`;
    const result = parseMenuImport(raw);
    expect(result.format).toBe("text");
    expect(result.categories).toHaveLength(2);

    expect(result.categories[0].nameAr).toBe("قهوه بارده Ice Coffe");
    expect(result.categories[0].descriptionAr).toContain("تقدم بدون سكر");
    expect(result.categories[0].items.map((i) => [i.nameAr, i.basePrice])).toEqual([
      ["كريم بورليه ايس لاتيه", 100],
      ["ايس كوكيز آند كريم لاتيه", 110],
    ]);

    expect(result.categories[1].nameAr).toBe("كوكتيلات");
    expect(result.categories[1].items[0].nameAr).toBe("فياجرا");
    expect(result.categories[1].items[0].basePrice).toBe(180);
    expect(result.categories[1].items[0].descriptionAr).toContain("أفوكادو".slice(1));
  });

  it("flags unpriced items for user review instead of dropping them", () => {
    const raw = `
كريب حلو
————
كريب دبي (١٣٠)
كريب من اختيارك " اي طعم تريد "
`;
    const result = parseMenuImport(raw);
    expect(result.categories[0].items).toHaveLength(2);
    expect(result.categories[0].items[1].basePrice).toBe(0);
    expect(result.categories[0].items[1].needsPriceReview).toBe(true);
  });

  it("parses Single/Double coffee lines cleanly", () => {
    const raw = `
القهوه
————
كولومبي single (٣٥) (٤٠) double
`;
    const result = parseMenuImport(raw);
    expect(result.categories[0].items[0].basePrice).toBe(35);
    expect(result.categories[0].items[0].descriptionAr).toContain("سنجل 35 / دبل 40");
  });

  it("parses CSV templates including UTF-8 BOM and quoted commas", () => {
    const csv = buildSampleCsvTemplate();
    const result = parseMenuImport(csv, "menu.csv");
    expect(result.format).toBe("csv");
    expect(result.categories).toHaveLength(3);
    expect(result.categories[0].items[0]).toMatchObject({
      nameAr: "شاي كرك",
      nameEn: "Karak Tea",
      basePrice: 50,
    });
  });

  it("parses the built-in sample text template with zero skipped lines", () => {
    const result = parseMenuImport(buildSampleTextTemplate());
    expect(result.categories).toHaveLength(3);
    expect(result.skippedLines).toHaveLength(0);
  });
});
