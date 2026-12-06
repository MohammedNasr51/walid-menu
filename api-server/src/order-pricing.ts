import crypto from "node:crypto";

export type SalesUnit = "piece" | "kg";
export type OrderLocale = "ar" | "en";
export type LocalizedText = { ar: string; en: string };

export type ProductOptionChoice = {
  name?: Partial<LocalizedText>;
  priceDelta?: number;
};

export type ProductOptionGroup = {
  name?: Partial<LocalizedText>;
  type?: "single" | "multi";
  required?: boolean;
  choices?: ProductOptionChoice[];
};

export type PricedProduct = {
  _id: unknown;
  name?: Partial<LocalizedText>;
  basePrice?: number;
  salesUnit?: string;
  available?: boolean;
  variantGroups?: ProductOptionGroup[];
  extraGroups?: ProductOptionGroup[];
};

export type RequestedChoice = {
  groupIndex: number;
  choiceIndexes: number[];
};

export type RequestedOrderItem = {
  productId: string;
  quantity: number;
  choices: RequestedChoice[];
  note: string;
  offerId?: string;
};

export type OrderChoiceSnapshot = {
  groupName: LocalizedText;
  choiceName: LocalizedText;
  priceDelta: number;
};

export type OrderItemSnapshot = {
  productId: unknown;
  name: LocalizedText;
  salesUnit: SalesUnit;
  quantity: number;
  basePrice: number;
  unitPrice: number;
  regularLineTotal?: number;
  discountAmount?: number;
  lineTotal: number;
  note: string;
  choices: OrderChoiceSnapshot[];
  offerId?: unknown;
  offerTitle?: LocalizedText;
};

export class OrderValidationError extends Error {
  status = 400;

  constructor(message: string) {
    super(message);
    this.name = "OrderValidationError";
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeLocalizedText(text?: Partial<LocalizedText>): LocalizedText {
  return {
    ar: typeof text?.ar === "string" ? text.ar : "",
    en: typeof text?.en === "string" ? text.en : "",
  };
}

export function isValidQuantityForUnit(quantity: number, salesUnit: SalesUnit): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) return false;
  if (salesUnit === "kg") {
    const hundredths = quantity * 100;
    return Math.abs(hundredths - Math.round(hundredths)) < 1e-8;
  }
  return Number.isInteger(quantity) && quantity >= 1;
}

export function priceOrderItems(
  requestedItems: RequestedOrderItem[],
  productsById: Map<string, PricedProduct>,
): { items: OrderItemSnapshot[]; total: number } {
  const snapshots: OrderItemSnapshot[] = [];

  for (const requested of requestedItems) {
    const product = productsById.get(requested.productId);
    if (!product || product.available === false) {
      throw new OrderValidationError("One or more products are unavailable");
    }

    const basePrice = Number(product.basePrice);
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      throw new OrderValidationError("One or more products have an invalid price");
    }

    const salesUnit: SalesUnit = product.salesUnit === "kg" ? "kg" : "piece";
    if (!isValidQuantityForUnit(requested.quantity, salesUnit)) {
      throw new OrderValidationError(
        salesUnit === "kg"
          ? "Kilogram products require a positive quantity with at most two decimal places"
          : "Piece products require a positive whole-number quantity",
      );
    }

    const optionGroups: ProductOptionGroup[] = [
      ...(Array.isArray(product.variantGroups) ? product.variantGroups : []),
      ...(Array.isArray(product.extraGroups) ? product.extraGroups : []),
    ];

    const seenGroups = new Set<number>();
    const satisfiedGroups = new Set<number>();
    const choiceSnapshots: OrderChoiceSnapshot[] = [];
    let choicesDelta = 0;

    for (const selection of requested.choices) {
      const { groupIndex, choiceIndexes } = selection;
      if (seenGroups.has(groupIndex)) {
        throw new OrderValidationError("Duplicate option group selection is not allowed");
      }
      seenGroups.add(groupIndex);

      if (groupIndex < 0 || groupIndex >= optionGroups.length) {
        throw new OrderValidationError("Selected option group does not exist");
      }

      const group = optionGroups[groupIndex];
      const groupChoices = Array.isArray(group.choices) ? group.choices : [];
      const seenChoices = new Set<number>();

      if (group.type !== "multi" && choiceIndexes.length > 1) {
        throw new OrderValidationError("Only one choice may be selected for a single-choice group");
      }

      for (const choiceIndex of choiceIndexes) {
        if (seenChoices.has(choiceIndex)) {
          throw new OrderValidationError("Duplicate option selection within a group is not allowed");
        }
        seenChoices.add(choiceIndex);

        if (choiceIndex < 0 || choiceIndex >= groupChoices.length) {
          throw new OrderValidationError("Selected option choice does not exist");
        }

        const choice = groupChoices[choiceIndex];
        const priceDelta = Number(choice.priceDelta ?? 0);
        if (!Number.isFinite(priceDelta)) {
          throw new OrderValidationError("Selected option has an invalid price delta");
        }

        choicesDelta += priceDelta;
        choiceSnapshots.push({
          groupName: normalizeLocalizedText(group.name),
          choiceName: normalizeLocalizedText(choice.name),
          priceDelta,
        });
      }

      if (choiceIndexes.length > 0) {
        satisfiedGroups.add(groupIndex);
      }
    }

    for (let groupIndex = 0; groupIndex < optionGroups.length; groupIndex += 1) {
      if (optionGroups[groupIndex]?.required && !satisfiedGroups.has(groupIndex)) {
        throw new OrderValidationError("A required product option must be selected");
      }
    }

    const rawUnitPrice = basePrice + choicesDelta;
    const unitPrice = roundMoney(rawUnitPrice);
    const lineTotal = roundMoney(rawUnitPrice * requested.quantity);

    snapshots.push({
      productId: product._id,
      name: normalizeLocalizedText(product.name),
      salesUnit,
      quantity: requested.quantity,
      basePrice,
      unitPrice,
      regularLineTotal: lineTotal,
      discountAmount: 0,
      lineTotal,
      note: requested.note.trim(),
      choices: choiceSnapshots,
    });
  }

  const total = roundMoney(snapshots.reduce((sum, item) => sum + item.lineTotal, 0));
  return { items: snapshots, total };
}

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateOrderReference(now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += REFERENCE_ALPHABET[bytes[i] % REFERENCE_ALPHABET.length];
  }
  return `ORD-${year}${month}${day}-${suffix}`;
}

function pickArabicFirst(text: LocalizedText): string {
  return text.ar?.trim() || text.en?.trim() || "";
}

function formatMoneyAmount(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

function formatArabicQuantityWithUnit(quantity: number, salesUnit: SalesUnit): string {
  return salesUnit === "kg" ? `${quantity} كجم` : `${quantity} قطعة`;
}

export function buildWhatsappMessage(params: {
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
}): string {
  const { reference, items, total } = params;
  const currency = "ج.م";
  const divider = "━━━━━━━━━━━━━━━";
  const lines: string[] = [];

  lines.push("🛍️ *طلب جديد*");
  lines.push(`رقم الطلب: *${reference}*`);
  lines.push(divider);
  lines.push("📋 *تفاصيل الطلب:*");
  lines.push("");

  let totalDiscount = 0;

  items.forEach((item, index) => {
    const itemName = pickArabicFirst(item.name);
    const qtyLabel = formatArabicQuantityWithUnit(item.quantity, item.salesUnit);
    const offerName = item.offerTitle ? pickArabicFirst(item.offerTitle) : "";
    const titleSuffix = offerName ? ` _(عرض: ${offerName})_` : "";

    lines.push(`${index + 1}. *${itemName}*${titleSuffix}`);
    lines.push(`   • الكمية: ${qtyLabel}`);

    if (item.choices.length > 0) {
      const formattedChoices = item.choices
        .map((choice) => {
          const groupLabel = pickArabicFirst(choice.groupName);
          const choiceLabel = pickArabicFirst(choice.choiceName);
          return groupLabel ? `${groupLabel}: ${choiceLabel}` : choiceLabel;
        })
        .join("، ");
      lines.push(`   • الاختيارات: ${formattedChoices}`);
    }

    if (item.note) {
      lines.push(`   • ملاحظة: ${item.note}`);
    }

    const discountAmt = typeof item.discountAmount === "number" && item.discountAmount > 0
      ? roundMoney(item.discountAmount)
      : 0;
    totalDiscount = roundMoney(totalDiscount + discountAmt);

    if (discountAmt > 0) {
      lines.push(`   • السعر: *${formatMoneyAmount(item.lineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(item.regularLineTotal ?? roundMoney(item.lineTotal + discountAmt))} ${currency})`);
    } else {
      lines.push(`   • السعر: *${formatMoneyAmount(item.lineTotal)} ${currency}*`);
    }

    if (index < items.length - 1) {
      lines.push("");
    }
  });

  lines.push(divider);
  if (totalDiscount > 0) {
    lines.push(`🏷️ إجمالي الخصم: ${formatMoneyAmount(totalDiscount)} ${currency}`);
  }
  lines.push(`💰 *الإجمالي المطلوب: ${formatMoneyAmount(total)} ${currency}*`);
  lines.push(divider);
  lines.push("📍 *بيانات التوصيل (يرجى استكمالها):*");
  lines.push("• الاسم: ");
  lines.push("• رقم الهاتف: ");
  lines.push("• العنوان بالتفصيل: ");

  return lines.join("\n");
}

export function buildWhatsappUrl(params: {
  whatsappDigits: string;
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
}): string {
  const message = buildWhatsappMessage(params);
  return `https://wa.me/${params.whatsappDigits}?text=${encodeURIComponent(message)}`;
}
