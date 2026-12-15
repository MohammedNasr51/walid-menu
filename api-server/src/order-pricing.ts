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

export type OrderCustomerInfo = {
  orderType?: "delivery" | "pickup";
  name?: string;
  phone?: string;
  address?: string;
  branch?: string;
};

function formatArabicItemCount(count: number): string {
  if (count === 1) return "صنف واحد";
  if (count === 2) return "صنفان";
  if (count >= 3 && count <= 10) return `${count} أصناف`;
  return `${count} صنف`;
}

export function buildWhatsappMessage(params: {
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
  customer?: OrderCustomerInfo;
}): string {
  const { reference, items, total, customer } = params;
  const currency = "ج.م";
  const divider = "──────────────";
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

  lines.push("*طلب جديد*");
  lines.push(`رقم الطلب: *${reference}*`);
  lines.push(divider);
  lines.push(`*تفاصيل الطلب (${formatArabicItemCount(entries.length)}):*`);
  lines.push("");

  let totalDiscount = 0;

  const formatChoicesText = (choices: OrderChoiceSnapshot[]): string =>
    choices
      .map((choice) => {
        const groupLabel = pickArabicFirst(choice.groupName);
        const choiceLabel = pickArabicFirst(choice.choiceName);
        return groupLabel ? `${groupLabel}: ${choiceLabel}` : choiceLabel;
      })
      .filter(Boolean)
      .join("، ");

  entries.forEach((entry, index) => {
    if (entry.kind === "item") {
      const { item } = entry;
      const itemName = pickArabicFirst(item.name);
      const qtyLabel = formatArabicQuantityWithUnit(item.quantity, item.salesUnit);

      const discountAmt = typeof item.discountAmount === "number" && item.discountAmount > 0
        ? roundMoney(item.discountAmount)
        : 0;
      totalDiscount = roundMoney(totalDiscount + discountAmt);

      const priceLabel = discountAmt > 0
        ? `*${formatMoneyAmount(item.lineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(item.regularLineTotal ?? roundMoney(item.lineTotal + discountAmt))} ${currency})`
        : `*${formatMoneyAmount(item.lineTotal)} ${currency}*`;

      lines.push(`*${index + 1}) ${itemName}*`);
      lines.push(`الكمية: ${qtyLabel} | السعر: ${priceLabel}`);

      if (item.choices.length > 0) {
        lines.push(`الاختيارات: ${formatChoicesText(item.choices)}`);
      }

      if (item.note) {
        lines.push(`ملاحظة: ${item.note}`);
      }
    } else {
      const firstItem = entry.items[0];
      const offerTitle =
        (firstItem.offerTitle ? pickArabicFirst(firstItem.offerTitle) : "") ||
        pickArabicFirst(firstItem.name) ||
        "عرض خاص";
      const isStandaloneOffer =
        entry.items.length === 1 && String(firstItem.productId) === entry.offerId;

      const offerLineTotal = roundMoney(entry.items.reduce((sum, item) => sum + item.lineTotal, 0));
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

      const priceLabel = offerDiscount > 0
        ? `*${formatMoneyAmount(offerLineTotal)} ${currency}* (بدلًا من ${formatMoneyAmount(offerRegularTotal)} ${currency})`
        : `*${formatMoneyAmount(offerLineTotal)} ${currency}*`;

      if (isStandaloneOffer) {
        const offerQty = firstItem.quantity;
        lines.push(`*${index + 1}) عرض: ${offerTitle}*`);
        lines.push(`الكمية: ${offerQty} عرض | السعر: ${priceLabel}`);
        if (firstItem.note) {
          lines.push(`ملاحظة: ${firstItem.note}`);
        }
      } else {
        const bundleQty =
          typeof firstItem.offerQuantity === "number" && firstItem.offerQuantity > 1
            ? firstItem.offerQuantity
            : 1;
        lines.push(`*${index + 1}) عرض: ${offerTitle}${bundleQty > 1 ? ` (× ${bundleQty})` : ""}*`);
        lines.push(`السعر: ${priceLabel}`);
        lines.push("محتويات العرض:");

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
          const choicesText = subItem.choices.length > 0 ? ` — ${formatChoicesText(subItem.choices)}` : "";
          const individualNote = !sharedNote && subItem.note ? ` (ملاحظة: ${subItem.note})` : "";
          lines.push(`- ${subName} (${subQty})${choicesText}${individualNote}`);
        });

        if (sharedNote) {
          lines.push(`ملاحظة: ${sharedNote}`);
        }
      }
    }

    if (index < entries.length - 1) {
      lines.push("");
    }
  });

  lines.push(divider);
  if (totalDiscount > 0) {
    lines.push(`إجمالي الخصم: ${formatMoneyAmount(totalDiscount)} ${currency}`);
  }
  lines.push(`*الإجمالي المطلوب: ${formatMoneyAmount(total)} ${currency}*`);
  lines.push(divider);

  const orderType = customer?.orderType === "pickup" ? "pickup" : "delivery";
  const customerName = customer?.name?.trim() || "";
  const customerPhone = customer?.phone?.trim() || "";
  const customerAddress = customer?.address?.trim() || "";
  const hasAnyCustomerInfo = Boolean(customerName || customerPhone || customerAddress || customer?.orderType === "pickup");

  if (orderType === "pickup") {
    lines.push("*نوع الطلب:* استلام من الفرع");
    lines.push(`الاسم: ${customerName}`);
    lines.push(`الهاتف: ${customerPhone}`);
  } else {
    lines.push(hasAnyCustomerInfo ? "*بيانات التوصيل:*" : "*بيانات التوصيل (يرجى استكمالها):*");
    lines.push(`الاسم: ${customerName}`);
    lines.push(`الهاتف: ${customerPhone}`);
    lines.push(`العنوان: ${customerAddress}`);
  }

  return lines.join("\n");
}

export function buildWhatsappUrl(params: {
  whatsappDigits: string;
  reference: string;
  locale: OrderLocale;
  items: OrderItemSnapshot[];
  total: number;
  customer?: OrderCustomerInfo;
}): string {
  const message = buildWhatsappMessage(params);
  return `https://wa.me/${params.whatsappDigits}?text=${encodeURIComponent(message)}`;
}
