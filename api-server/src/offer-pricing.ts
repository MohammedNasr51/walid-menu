import {
  isValidQuantityForUnit,
  normalizeLocalizedText,
  OrderValidationError,
  roundMoney,
  type LocalizedText,
  type PricedProduct,
  type ProductOptionGroup,
  type RequestedChoice,
  type SalesUnit,
} from "./order-pricing.ts";

export type OfferDiscountType = "none" | "percentage" | "fixed";

export type OfferDiscount = {
  type: OfferDiscountType;
  value: number;
};

export type OfferItemInput = {
  productId: string;
  quantity: number;
  choices: RequestedChoice[];
  note: string;
};

export type OfferDocumentLike = {
  _id: unknown;
  tenantId?: unknown;
  title?: Partial<LocalizedText>;
  description?: Partial<LocalizedText>;
  badge?: Partial<LocalizedText>;
  image?: string;
  discount?: { type?: string; value?: number };
  customPrice?: number | null;
  originalPrice?: number | null;
  items?: Array<{
    productId: unknown;
    quantity: number;
    choices?: RequestedChoice[];
    note?: string;
  }>;
  validFrom?: Date | string | null;
  validTo?: Date | string | null;
  active?: boolean;
  sortOrder?: number;
  createdAt?: Date | string;
  updatedAt?: Date | string | null;
};

export type PricedOfferItem = {
  productId: string;
  productName: LocalizedText;
  salesUnit: SalesUnit;
  available: boolean;
  quantity: number;
  choices: RequestedChoice[];
  choiceLabels: Array<{ groupName: LocalizedText; choiceName: LocalizedText; priceDelta: number }>;
  note: string;
  unitPrice: number;
  regularLineTotal: number;
  discountAmount: number;
  lineTotal: number;
};

export type OfferScheduleStatus =
  | "active"
  | "scheduled"
  | "expired"
  | "disabled"
  | "unavailable_items";

export type SerializedOffer = {
  _id: string;
  title: LocalizedText;
  description: LocalizedText;
  badge: LocalizedText;
  image: string;
  discount: OfferDiscount;
  customPrice: number | null;
  originalPrice: number | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  sortOrder: number;
  status: OfferScheduleStatus;
  regularTotal: number;
  discountAmount: number;
  offerTotal: number;
  items: PricedOfferItem[];
  updatedAt?: string | null;
};

export function normalizeOfferDiscount(discount?: { type?: string; value?: number }): OfferDiscount {
  const type: OfferDiscountType =
    discount?.type === "percentage" || discount?.type === "fixed" ? discount.type : "none";
  if (type === "none") return { type: "none", value: 0 };
  const numeric = Number(discount?.value ?? 0);
  if (!Number.isFinite(numeric) || numeric < 0) return { type: "none", value: 0 };
  const clamped = type === "percentage" ? Math.min(100, numeric) : numeric;
  return { type, value: roundMoney(clamped) };
}

export function applyOfferDiscountToLineTotals(
  regularLineTotals: number[],
  discount: OfferDiscount,
): { lineDiscounts: number[]; lineTotals: number[]; regularTotal: number; discountAmount: number; offerTotal: number } {
  const regularTotal = roundMoney(regularLineTotals.reduce((sum, val) => sum + val, 0));
  if (regularLineTotals.length === 0 || regularTotal <= 0 || discount.type === "none" || discount.value <= 0) {
    return {
      lineDiscounts: regularLineTotals.map(() => 0),
      lineTotals: [...regularLineTotals],
      regularTotal,
      discountAmount: 0,
      offerTotal: regularTotal,
    };
  }

  if (discount.type === "percentage") {
    const factor = 1 - Math.min(100, Math.max(0, discount.value)) / 100;
    const lineTotals = regularLineTotals.map((line) => roundMoney(line * factor));
    const lineDiscounts = regularLineTotals.map((line, i) => roundMoney(line - lineTotals[i]));
    const offerTotal = roundMoney(lineTotals.reduce((sum, val) => sum + val, 0));
    const discountAmount = roundMoney(regularTotal - offerTotal);
    return { lineDiscounts, lineTotals, regularTotal, discountAmount, offerTotal };
  }

  // Fixed discount: allocate proportionally across lines with remainder on last line (zero drift).
  const totalDiscount = roundMoney(Math.min(discount.value, regularTotal));
  const lineDiscounts: number[] = [];
  let allocated = 0;

  for (let i = 0; i < regularLineTotals.length; i += 1) {
    const isLast = i === regularLineTotals.length - 1;
    const share = isLast
      ? roundMoney(totalDiscount - allocated)
      : roundMoney((totalDiscount * regularLineTotals[i]) / regularTotal);
    const bounded = roundMoney(Math.min(regularLineTotals[i], Math.max(0, share)));
    lineDiscounts.push(bounded);
    allocated = roundMoney(allocated + bounded);
  }

  const lineTotals = regularLineTotals.map((line, i) => roundMoney(Math.max(0, line - lineDiscounts[i])));
  const offerTotal = roundMoney(lineTotals.reduce((sum, val) => sum + val, 0));
  const discountAmount = roundMoney(regularTotal - offerTotal);
  return { lineDiscounts, lineTotals, regularTotal, discountAmount, offerTotal };
}

export function validateOfferItemsAgainstProducts(
  items: OfferItemInput[],
  productsById: Map<string, PricedProduct>,
): void {
  for (const item of items) {
    const product = productsById.get(item.productId);
    if (!product) {
      throw new OrderValidationError("One or more offer products do not belong to this restaurant");
    }

    const salesUnit: SalesUnit = product.salesUnit === "kg" ? "kg" : "piece";
    if (!isValidQuantityForUnit(item.quantity, salesUnit)) {
      throw new OrderValidationError(
        salesUnit === "kg"
          ? "Kilogram offer items require a positive quantity with at most two decimal places"
          : "Piece offer items require a positive whole-number quantity",
      );
    }

    const optionGroups: ProductOptionGroup[] = [
      ...(Array.isArray(product.variantGroups) ? product.variantGroups : []),
      ...(Array.isArray(product.extraGroups) ? product.extraGroups : []),
    ];

    const seenGroups = new Set<number>();
    const satisfiedGroups = new Set<number>();

    for (const selection of item.choices) {
      if (seenGroups.has(selection.groupIndex)) {
        throw new OrderValidationError("Duplicate option group selection in offer item");
      }
      seenGroups.add(selection.groupIndex);
      if (selection.groupIndex < 0 || selection.groupIndex >= optionGroups.length) {
        throw new OrderValidationError("Selected offer option group does not exist");
      }
      const group = optionGroups[selection.groupIndex];
      const groupChoices = Array.isArray(group.choices) ? group.choices : [];
      if (group.type !== "multi" && selection.choiceIndexes.length > 1) {
        throw new OrderValidationError("Only one choice may be selected for a single-choice group");
      }
      const seenChoices = new Set<number>();
      for (const choiceIndex of selection.choiceIndexes) {
        if (seenChoices.has(choiceIndex)) {
          throw new OrderValidationError("Duplicate choice selection within an offer option group");
        }
        seenChoices.add(choiceIndex);
        if (choiceIndex < 0 || choiceIndex >= groupChoices.length) {
          throw new OrderValidationError("Selected offer choice does not exist");
        }
      }
      if (selection.choiceIndexes.length > 0) {
        satisfiedGroups.add(selection.groupIndex);
      }
    }

    for (let groupIndex = 0; groupIndex < optionGroups.length; groupIndex += 1) {
      if (optionGroups[groupIndex]?.required && !satisfiedGroups.has(groupIndex)) {
        throw new OrderValidationError("Offer item is missing a required product option");
      }
    }
  }
}

export function computeOfferScheduleStatus(
  offer: OfferDocumentLike,
  hasUnavailableItem: boolean,
  now = new Date(),
): OfferScheduleStatus {
  if (offer.active === false) return "disabled";
  const nowMs = now.getTime();
  const fromMs = offer.validFrom ? new Date(offer.validFrom).getTime() : null;
  const toMs = offer.validTo ? new Date(offer.validTo).getTime() : null;
  if (fromMs !== null && Number.isFinite(fromMs) && nowMs < fromMs) return "scheduled";
  if (toMs !== null && Number.isFinite(toMs) && nowMs > toMs) return "expired";
  if (hasUnavailableItem) return "unavailable_items";
  return "active";
}

export function priceOffer(
  offer: OfferDocumentLike,
  productsById: Map<string, PricedProduct>,
  now = new Date(),
): SerializedOffer {
  const discount = normalizeOfferDiscount(offer.discount);
  const rawItems = Array.isArray(offer.items) ? offer.items : [];

  if (rawItems.length === 0) {
    const customPrice =
      typeof offer.customPrice === "number" && Number.isFinite(offer.customPrice) && offer.customPrice > 0
        ? roundMoney(offer.customPrice)
        : null;

    if (customPrice !== null) {
      const originalPrice =
        typeof offer.originalPrice === "number" && Number.isFinite(offer.originalPrice) && offer.originalPrice > customPrice
          ? roundMoney(offer.originalPrice)
          : null;
      const regularTotal = originalPrice ?? customPrice;
      const discountAmount = roundMoney(Math.max(0, regularTotal - customPrice));
      const status = computeOfferScheduleStatus(offer, false, now);

      return {
        _id: String(offer._id),
        title: normalizeLocalizedText(offer.title),
        description: normalizeLocalizedText(offer.description),
        badge: normalizeLocalizedText(offer.badge),
        image: typeof offer.image === "string" ? offer.image : "",
        discount: { type: "none", value: 0 },
        customPrice,
        originalPrice,
        validFrom: offer.validFrom ? new Date(offer.validFrom).toISOString() : null,
        validTo: offer.validTo ? new Date(offer.validTo).toISOString() : null,
        active: offer.active !== false,
        sortOrder: typeof offer.sortOrder === "number" ? offer.sortOrder : 0,
        status,
        regularTotal,
        discountAmount,
        offerTotal: customPrice,
        items: [],
        ...(offer.updatedAt ? { updatedAt: new Date(offer.updatedAt).toISOString() } : {}),
      };
    }
  }

  let hasUnavailableItem = rawItems.length === 0;

  const preliminary = rawItems.map((item) => {
    const productId = String(item.productId);
    const product = productsById.get(productId);
    let available = Boolean(product && product.available !== false);

    const salesUnit: SalesUnit = product?.salesUnit === "kg" ? "kg" : "piece";
    if (!isValidQuantityForUnit(item.quantity, salesUnit)) {
      available = false;
    }

    const basePrice = Number(product?.basePrice ?? 0);
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      available = false;
    }

    const variantGroupsList = Array.isArray(product?.variantGroups) ? product!.variantGroups! : [];
    const extraGroupsList = Array.isArray(product?.extraGroups) ? product!.extraGroups! : [];
    const variantGroupCount = variantGroupsList.length;
    const optionGroups: ProductOptionGroup[] = [
      ...variantGroupsList,
      ...extraGroupsList,
    ];

    const normalizedChoices: RequestedChoice[] = Array.isArray(item.choices)
      ? item.choices.map((c) => ({
          groupIndex: c.groupIndex,
          choiceIndexes: Array.isArray(c.choiceIndexes) ? [...c.choiceIndexes] : [],
          ...(c.choiceQuantities ? { choiceQuantities: { ...c.choiceQuantities } } : {}),
        }))
      : [];

    const choiceLabels: Array<{ groupName: LocalizedText; choiceName: LocalizedText; priceDelta: number }> = [];
    const seenGroups = new Set<number>();
    const satisfiedGroups = new Set<number>();
    let variantsDelta = 0;
    let extrasTotal = 0;

    for (const selection of normalizedChoices) {
      if (seenGroups.has(selection.groupIndex)) {
        available = false;
        continue;
      }
      seenGroups.add(selection.groupIndex);

      const group = optionGroups[selection.groupIndex];
      const isExtraGroup = selection.groupIndex >= variantGroupCount;
      if (!group || !Array.isArray(group.choices)) {
        available = false;
        continue;
      }

      if (group.type !== "multi" && selection.choiceIndexes.length > 1) {
        available = false;
      }

      const seenChoices = new Set<number>();
      let validCount = 0;
      for (const choiceIndex of selection.choiceIndexes) {
        if (seenChoices.has(choiceIndex)) {
          available = false;
          continue;
        }
        seenChoices.add(choiceIndex);

        const choice = group.choices[choiceIndex];
        if (!choice) {
          available = false;
          continue;
        }
        const priceDelta = Number(choice.priceDelta ?? 0);
        if (!Number.isFinite(priceDelta)) {
          available = false;
          continue;
        }
        const qty = selection.choiceQuantities?.[String(choiceIndex)] ?? 1;
        validCount += 1;
        if (isExtraGroup) {
          extrasTotal += priceDelta * qty;
        } else {
          variantsDelta += priceDelta * qty;
        }
        choiceLabels.push({
          groupName: normalizeLocalizedText(group.name),
          choiceName: normalizeLocalizedText(choice.name),
          priceDelta,
        });
      }

      if (validCount > 0) {
        satisfiedGroups.add(selection.groupIndex);
      }
    }

    for (let groupIndex = 0; groupIndex < optionGroups.length; groupIndex += 1) {
      if (optionGroups[groupIndex]?.required && !satisfiedGroups.has(groupIndex)) {
        available = false;
      }
    }

    if (!available) hasUnavailableItem = true;

    const rawUnitPrice = (Number.isFinite(basePrice) ? basePrice : 0) + variantsDelta;
    const unitPrice = roundMoney(rawUnitPrice);
    const regularLineTotal = roundMoney(rawUnitPrice * item.quantity + extrasTotal);

    return {
      productId,
      productName: normalizeLocalizedText(product?.name),
      salesUnit,
      available,
      quantity: item.quantity,
      choices: normalizedChoices,
      choiceLabels,
      note: typeof item.note === "string" ? item.note.trim() : "",
      unitPrice,
      regularLineTotal,
    };
  });

  const priced = applyOfferDiscountToLineTotals(
    preliminary.map((line) => line.regularLineTotal),
    discount,
  );

  const items: PricedOfferItem[] = preliminary.map((line, index) => ({
    ...line,
    discountAmount: priced.lineDiscounts[index],
    lineTotal: priced.lineTotals[index],
  }));

  const status = computeOfferScheduleStatus(offer, hasUnavailableItem, now);

  return {
    _id: String(offer._id),
    title: normalizeLocalizedText(offer.title),
    description: normalizeLocalizedText(offer.description),
    badge: normalizeLocalizedText(offer.badge),
    image: typeof offer.image === "string" ? offer.image : "",
    discount,
    customPrice: null,
    originalPrice: null,
    validFrom: offer.validFrom ? new Date(offer.validFrom).toISOString() : null,
    validTo: offer.validTo ? new Date(offer.validTo).toISOString() : null,
    active: offer.active !== false,
    sortOrder: typeof offer.sortOrder === "number" ? offer.sortOrder : 0,
    status,
    regularTotal: priced.regularTotal,
    discountAmount: priced.discountAmount,
    offerTotal: priced.offerTotal,
    items,
    ...(offer.updatedAt ? { updatedAt: new Date(offer.updatedAt).toISOString() } : {}),
  };
}

export function normalizeChoiceSignature(choices: RequestedChoice[]): string {
  return JSON.stringify(
    [...choices]
      .filter((c) => c.choiceIndexes.length > 0)
      .map((c) => ({
        groupIndex: c.groupIndex,
        choices: [...c.choiceIndexes]
          .sort((a, b) => a - b)
          .map((idx) => {
            const qty = c.choiceQuantities?.[String(idx)];
            return [idx, typeof qty === "number" && Number.isInteger(qty) && qty > 1 ? qty : 1];
          }),
      }))
      .sort((a, b) => a.groupIndex - b.groupIndex),
  );
}
