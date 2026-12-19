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
  choiceQuantities?: Record<string, number>;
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
  quantity?: number;
  kind?: "variant" | "extra";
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
  offerQuantity?: number;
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

    const variantGroupsList = Array.isArray(product.variantGroups) ? product.variantGroups : [];
    const extraGroupsList = Array.isArray(product.extraGroups) ? product.extraGroups : [];
    const variantGroupCount = variantGroupsList.length;
    const optionGroups: ProductOptionGroup[] = [
      ...variantGroupsList,
      ...extraGroupsList,
    ];

    const seenGroups = new Set<number>();
    const satisfiedGroups = new Set<number>();
    const choiceSnapshots: OrderChoiceSnapshot[] = [];
    let variantsDelta = 0;
    let extrasTotal = 0;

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
      const isExtraGroup = groupIndex >= variantGroupCount;
      const groupChoices = Array.isArray(group.choices) ? group.choices : [];
      const seenChoices = new Set<number>();
      const rawQuantities = selection.choiceQuantities;

      if (group.type !== "multi" && choiceIndexes.length > 1) {
        throw new OrderValidationError("Only one choice may be selected for a single-choice group");
      }

      if (rawQuantities !== undefined) {
        if (!rawQuantities || typeof rawQuantities !== "object" || Array.isArray(rawQuantities)) {
          throw new OrderValidationError("Invalid option quantities");
        }
        const selectedSet = new Set(choiceIndexes);
        for (const [key, qty] of Object.entries(rawQuantities)) {
          if (!/^\d+$/.test(key)) {
            throw new OrderValidationError("Invalid option quantity key");
          }
          const idx = Number(key);
          if (!selectedSet.has(idx)) {
            throw new OrderValidationError("Quantity provided for an unselected option");
          }
          if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
            throw new OrderValidationError("Option quantity must be a whole number between 1 and 99");
          }
          if (group.type !== "multi" && qty !== 1) {
            throw new OrderValidationError("Quantity greater than 1 is only allowed for multi-choice options");
          }
        }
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

        const choiceQty = rawQuantities?.[String(choiceIndex)] ?? 1;
        if (isExtraGroup) {
          extrasTotal += priceDelta * choiceQty;
        } else {
          variantsDelta += priceDelta * choiceQty;
        }
        choiceSnapshots.push({
          groupName: normalizeLocalizedText(group.name),
          choiceName: normalizeLocalizedText(choice.name),
          priceDelta,
          ...(choiceQty > 1 ? { quantity: choiceQty } : {}),
          ...(isExtraGroup ? { kind: "extra" as const } : {}),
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

    const rawUnitPrice = basePrice + variantsDelta;
    const unitPrice = roundMoney(rawUnitPrice);
    const lineTotal = roundMoney(rawUnitPrice * requested.quantity + extrasTotal);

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

export type OrderCustomerInfo = {
  orderType?: "delivery" | "pickup";
  name?: string;
  phone?: string;
  address?: string;
  branch?: string;
};

const DEFAULT_BUSINESS_NAME_AR = "حلواني وليد الطنطاوي";
const ITEM_NUMBER_EMOJIS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"] as const;

function formatItemNumber(index: number): string {
  if (index >= 0 && index < ITEM_NUMBER_EMOJIS.length) {
    return ITEM_NUMBER_EMOJIS[index];
  }
  return `*(${index + 1})*`;
}

export type OrderDeliverySummary = {
  feeMode?: "by_area" | "fixed" | "free";
  deliveryFee?: number;
  noteAr?: string;
};

function groupVariantChoices(choices: OrderChoiceSnapshot[]): Array<{ groupLabel: string; values: string[] }> {
  const grouped: Array<{ groupLabel: string; values: string[] }> = [];
  const byGroup = new Map<string, { groupLabel: string; values: string[] }>();

  for (const choice of choices) {
    const choiceLabel = pickArabicFirst(choice.choiceName);
    if (!choiceLabel) continue;
    const groupLabel = pickArabicFirst(choice.groupName);
    const qtySuffix = typeof choice.quantity === "number" && choice.quantity > 1 ? ` × ${choice.quantity}` : "";
    const formattedValue = `${choiceLabel}${qtySuffix}`;
    const existing = byGroup.get(groupLabel);
    if (existing) {
      existing.values.push(formattedValue);
    } else {
      const next = { groupLabel, values: [formattedValue] };
      byGroup.set(groupLabel, next);
      grouped.push(next);
    }
  }

  return grouped;
}

export function buildWhatsappMessage(params: {
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
  customer?: OrderCustomerInfo;
  businessName?: string;
  orderNote?: string;
  delivery?: OrderDeliverySummary;
}): string {
  const { reference, items, total, customer, businessName, orderNote, delivery } = params;
  const currency = "ج.م";
  const divider = "━━━━━━━━━━━━━━";
  const displayBiz = businessName?.trim() || DEFAULT_BUSINESS_NAME_AR;
  const lines: string[] = [];

  type WhatsappEntry =
    | { kind: "item"; item: OrderItemSnapshot }
    | { kind: "offer"; offerId: string; items: OrderItemSnapshot[] };

  const entries: WhatsappEntry[] = [];
  const offerEntriesById = new Map<string, Extract<WhatsappEntry, { kind: "offer" }>>();

  for (const item of items) {
    if (!item.offerId) {
      entries.push({ kind: "item", item });
      continue;
    }
    const offerKey = String(item.offerId);
    const existingOffer = offerEntriesById.get(offerKey);
    if (existingOffer) {
      existingOffer.items.push(item);
    } else {
      const nextOffer: Extract<WhatsappEntry, { kind: "offer" }> = {
        kind: "offer",
        offerId: offerKey,
        items: [item],
      };
      offerEntriesById.set(offerKey, nextOffer);
      entries.push(nextOffer);
    }
  }

  // Branded opening (checkout summary — never claims order is received or confirmed)
  lines.push(`✨ *${displayBiz}* ✨`);
  lines.push("لحظات حلوة تبدأ من عندنا 🤎");
  lines.push("");
  lines.push(`🧾 رقم الطلب: *${reference}*`);
  lines.push("");
  lines.push(divider);
  lines.push("");
  lines.push("🛍️ *تفاصيل طلبك*");
  lines.push("");

  let totalDiscount = 0;
  let itemsSubtotal = 0;

  const formatInlineChoices = (choices: OrderChoiceSnapshot[]): string =>
    choices
      .map((choice) => {
        const groupLabel = pickArabicFirst(choice.groupName);
        const choiceLabel = pickArabicFirst(choice.choiceName);
        if (!choiceLabel) return "";
        const qtySuffix = typeof choice.quantity === "number" && choice.quantity > 1 ? ` × ${choice.quantity}` : "";
        return groupLabel ? `${groupLabel}: ${choiceLabel}${qtySuffix}` : `${choiceLabel}${qtySuffix}`;
      })
      .filter(Boolean)
      .join("، ");

  entries.forEach((entry, index) => {
    const numBadge = formatItemNumber(index);

    if (entry.kind === "item") {
      const { item } = entry;
      const itemName = pickArabicFirst(item.name);
      const qtyLabel = formatArabicQuantityWithUnit(item.quantity, item.salesUnit);
      itemsSubtotal = roundMoney(itemsSubtotal + item.lineTotal);

      const discountAmt =
        typeof item.discountAmount === "number" && item.discountAmount > 0 ? roundMoney(item.discountAmount) : 0;
      totalDiscount = roundMoney(totalDiscount + discountAmt);
      const regularTotal = item.regularLineTotal ?? roundMoney(item.lineTotal + discountAmt);

      const variantChoices = item.choices.filter((c) => c.kind !== "extra");
      const extraChoices = item.choices.filter((c) => c.kind === "extra");
      const trimmedNote = (item.note || "").trim();

      lines.push(`${numBadge} *${itemName}*`);
      lines.push(item.salesUnit === "kg" ? `   ⚖️ الوزن: ${qtyLabel}` : `   🍽️ الكمية: ${qtyLabel}`);

      for (const group of groupVariantChoices(variantChoices)) {
        const label = group.groupLabel || "الاختيار";
        lines.push(`   🔸 ${label}: ${group.values.join("، ")}`);
      }

      const extraLines = extraChoices
        .map((extra) => {
          const label = pickArabicFirst(extra.choiceName);
          if (!label) return "";
          const eqty = typeof extra.quantity === "number" && extra.quantity > 1 ? extra.quantity : 1;
          const eTotal = roundMoney(extra.priceDelta * eqty);
          const costPart = eTotal > 0 ? ` (${formatMoneyAmount(eTotal)} ${currency})` : "";
          return `      ▫️ ${label} × ${eqty}${costPart}`;
        })
        .filter(Boolean);

      if (extraLines.length > 0) {
        lines.push("   ➕ الإضافات:");
        lines.push(...extraLines);
      }

      if (trimmedNote) {
        lines.push(`   📝 ملاحظة: ${trimmedNote}`);
      }

      if (extraLines.length > 0) {
        if (discountAmt > 0) {
          lines.push(
            `   🏷️ إجمالي الصنف: *${formatMoneyAmount(item.lineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(regularTotal)} ${currency})`,
          );
        } else {
          lines.push(`   💵 إجمالي الصنف: *${formatMoneyAmount(item.lineTotal)} ${currency}*`);
        }
      } else if (discountAmt > 0) {
        lines.push(
          `   🏷️ السعر: *${formatMoneyAmount(item.lineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(regularTotal)} ${currency})`,
        );
      } else if (item.quantity !== 1) {
        lines.push(
          `   💵 السعر: ${formatMoneyAmount(item.unitPrice)} ${currency} × ${item.quantity} = *${formatMoneyAmount(item.lineTotal)} ${currency}*`,
        );
      } else {
        lines.push(`   💵 السعر: *${formatMoneyAmount(item.lineTotal)} ${currency}*`);
      }
    } else {
      const firstItem = entry.items[0];
      const offerTitle =
        (firstItem.offerTitle ? pickArabicFirst(firstItem.offerTitle) : "") ||
        pickArabicFirst(firstItem.name) ||
        "عرض خاص";
      const isStandaloneOffer = entry.items.length === 1 && String(firstItem.productId) === entry.offerId;

      const offerLineTotal = roundMoney(entry.items.reduce((sum, item) => sum + item.lineTotal, 0));
      itemsSubtotal = roundMoney(itemsSubtotal + offerLineTotal);
      const offerDiscount = roundMoney(
        entry.items.reduce(
          (sum, item) => sum + (typeof item.discountAmount === "number" && item.discountAmount > 0 ? item.discountAmount : 0),
          0,
        ),
      );
      const offerRegularTotal = roundMoney(
        entry.items.reduce(
          (sum, item) =>
            sum + (item.regularLineTotal ?? roundMoney(item.lineTotal + (typeof item.discountAmount === "number" ? item.discountAmount : 0))),
          0,
        ),
      );
      totalDiscount = roundMoney(totalDiscount + offerDiscount);

      const offerPriceText =
        offerDiscount > 0
          ? `*${formatMoneyAmount(offerLineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(offerRegularTotal)} ${currency})`
          : `*${formatMoneyAmount(offerLineTotal)} ${currency}*`;
      const offerPriceIcon = offerDiscount > 0 ? "🏷️" : "💵";

      if (isStandaloneOffer) {
        const offerQty = firstItem.quantity;
        const trimmedNote = (firstItem.note || "").trim();
        lines.push(`${numBadge} 🎁 *عرض: ${offerTitle}*`);
        lines.push(`   🍽️ الكمية: ${offerQty} عرض`);
        if (trimmedNote) {
          lines.push(`   📝 ملاحظة: ${trimmedNote}`);
        }
        lines.push(`   ${offerPriceIcon} السعر: ${offerPriceText}`);
      } else {
        const bundleQty =
          typeof firstItem.offerQuantity === "number" && firstItem.offerQuantity > 1 ? firstItem.offerQuantity : 1;
        lines.push(`${numBadge} 🎁 *عرض: ${offerTitle}${bundleQty > 1 ? ` (× ${bundleQty})` : ""}*`);
        lines.push("   📦 محتويات العرض:");

        const trimmedNotes = entry.items.map((item) => (item.note || "").trim());
        const sharedNote =
          entry.items.length > 1 &&
          trimmedNotes[0].length > 0 &&
          trimmedNotes.every((noteText) => noteText === trimmedNotes[0])
            ? trimmedNotes[0]
            : "";

        entry.items.forEach((subItem) => {
          const subName = pickArabicFirst(subItem.name);
          const subQty = formatArabicQuantityWithUnit(subItem.quantity, subItem.salesUnit);
          const choicesText = subItem.choices.length > 0 ? ` — ${formatInlineChoices(subItem.choices)}` : "";
          const individualNote = !sharedNote && subItem.note?.trim() ? ` (ملاحظة: ${subItem.note.trim()})` : "";
          lines.push(`      ▫️ ${subName} (${subQty})${choicesText}${individualNote}`);
        });

        if (sharedNote) {
          lines.push(`   📝 ملاحظة: ${sharedNote}`);
        }
        lines.push(`   ${offerPriceIcon} سعر العرض: ${offerPriceText}`);
      }
    }

    if (index < entries.length - 1) {
      lines.push("");
    }
  });

  const orderType = customer?.orderType === "pickup" ? "pickup" : "delivery";
  const deliveryMode = delivery?.feeMode ?? "by_area";
  const deliveryFee =
    orderType === "delivery" && deliveryMode === "fixed" && typeof delivery?.deliveryFee === "number" && delivery.deliveryFee > 0
      ? roundMoney(delivery.deliveryFee)
      : 0;
  const isDeliveryByArea = orderType === "delivery" && deliveryMode === "by_area";

  // Financial summary
  lines.push("");
  lines.push(divider);
  lines.push("");
  lines.push("🧾 *حساب طلبك*");
  lines.push("");
  lines.push(`💳 مجموع الأصناف: ${formatMoneyAmount(itemsSubtotal)} ${currency}`);

  if (totalDiscount > 0) {
    lines.push("");
    lines.push(`🏷️ التوفير: ${formatMoneyAmount(totalDiscount)} ${currency}`);
  }

  lines.push("");
  if (orderType === "pickup") {
    lines.push("🏪 التوصيل: استلام من الفرع (بدون رسوم توصيل)");
  } else if (deliveryMode === "free") {
    lines.push("🛵 التوصيل: مجاني");
  } else if (deliveryFee > 0) {
    lines.push(`🛵 رسوم التوصيل: ${formatMoneyAmount(deliveryFee)} ${currency}`);
  } else if (deliveryMode === "fixed") {
    lines.push("🛵 التوصيل: مجاني");
  } else {
    const feeNote = delivery?.noteAr?.trim() || "تُحدَّد رسوم التوصيل حسب المنطقة عبر واتساب";
    lines.push(`🛵 التوصيل: ${feeNote}`);
  }

  lines.push("");
  lines.push(`💰 *الإجمالي: ${formatMoneyAmount(total)} ${currency}*`);
  if (isDeliveryByArea) {
    lines.push("(غير شامل رسوم التوصيل)");
  }

  // Customer & order details
  const customerName = customer?.name?.trim() || "";
  const customerPhone = customer?.phone?.trim() || "";
  const customerAddress = customer?.address?.trim() || "";
  const trimmedOrderNote = orderNote?.trim() || "";

  lines.push("");
  lines.push(divider);
  lines.push("");
  lines.push("📋 *بيانات الطلب*");
  lines.push("");
  lines.push(`📦 نوع الطلب: ${orderType === "pickup" ? "استلام من الفرع" : "توصيل للمنزل"}`);

  if (customerName) {
    lines.push("");
    lines.push(`👤 الاسم: ${customerName}`);
  }

  if (customerPhone) {
    lines.push("");
    lines.push(`📞 الهاتف: ${customerPhone}`);
  }

  if (orderType === "delivery" && customerAddress) {
    lines.push("");
    lines.push("📍 العنوان:");
    lines.push(customerAddress);
  }

  if (trimmedOrderNote) {
    lines.push("");
    lines.push("📝 ملاحظات الطلب:");
    lines.push(trimmedOrderNote);
  }

  // Branded closing
  lines.push("");
  lines.push(divider);
  lines.push("");
  lines.push(`🤎 شكرًا لاختيارك ${displayBiz}`);
  lines.push("");
  lines.push("دايمًا بنحلّي لحظاتكم ✨");

  return lines.join("\n");
}

export function buildWhatsappUrl(params: {
  whatsappDigits: string;
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
  customer?: OrderCustomerInfo;
  businessName?: string;
  orderNote?: string;
  delivery?: OrderDeliverySummary;
}): string {
  const message = buildWhatsappMessage(params);
  // Use api.whatsapp.com/send directly instead of wa.me to avoid the wa.me HTTP 302 redirect
  // that corrupts 4-byte UTF-8 emojis into U+FFFD replacement characters on Windows WhatsApp Desktop.
  return `https://api.whatsapp.com/send?phone=${encodeURIComponent(params.whatsappDigits)}&text=${encodeURIComponent(message)}`;
}
