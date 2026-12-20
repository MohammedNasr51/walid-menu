import type { Language, LocalizedText, Offer, Product } from "./types";
import { isValidQuantity } from "./quantity";

export type CartChoice = {
  groupIndex: number;
  choiceIndexes: number[];
  choiceQuantities?: Record<string, number>;
};
export const MAX_EXTRA_QUANTITY = 99;

export function getChoiceQuantity(choice: Pick<CartChoice, "choiceQuantities">, choiceIndex: number): number {
  const raw = choice.choiceQuantities?.[String(choiceIndex)];
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= MAX_EXTRA_QUANTITY ? raw : 1;
}
export type CartOfferItem = {
  productId: string;
  quantity: number;
  choices: CartChoice[];
  note: string;
};
export type CartLine = {
  id: string;
  productId: string;
  productName?: LocalizedText;
  quantity: number;
  choices: CartChoice[];
  note: string;
  offerId?: string;
  offerTitle?: LocalizedText;
  offerDescription?: LocalizedText;
  offerBundleId?: string;
  offerItemIndex?: number;
  offerItems?: CartOfferItem[];
};

export type CustomerCheckoutInfo = {
  orderType: "delivery" | "pickup";
  name: string;
  phone: string;
  address: string;
  branch: string;
};

const KEY = "waleed-menu-cart-v1";
const ATTEMPT_KEY = "waleed-menu-checkout-v1";
const CUSTOMER_KEY = "waleed-menu-customer-v1";
const MAX_CHECKOUT_LINES = 30;

export const DEFAULT_CUSTOMER_INFO: CustomerCheckoutInfo = {
  orderType: "delivery",
  name: "",
  phone: "",
  address: "",
  branch: "",
};

export function readCustomerInfo(): CustomerCheckoutInfo {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOMER_KEY) || "null") as Partial<CustomerCheckoutInfo> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_CUSTOMER_INFO };
    return {
      orderType: raw.orderType === "pickup" ? "pickup" : "delivery",
      name: typeof raw.name === "string" ? raw.name.slice(0, 100) : "",
      phone: typeof raw.phone === "string" ? raw.phone.slice(0, 30) : "",
      address: typeof raw.address === "string" ? raw.address.slice(0, 300) : "",
      branch: typeof raw.branch === "string" ? raw.branch.slice(0, 120) : "",
    };
  } catch {
    return { ...DEFAULT_CUSTOMER_INFO };
  }
}

export function writeCustomerInfo(info: CustomerCheckoutInfo): void {
  try {
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify(info));
  } catch {
    /* Ignore storage quota errors. */
  }
}

export type CustomerInfoField = "name" | "phone" | "address";

export type CustomerValidationResult = {
  valid: boolean;
  missingFields: CustomerInfoField[];
  errors: Partial<Record<CustomerInfoField, string>>;
};

function normalizeArabicNumerals(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

export const MAX_CUSTOMER_NAME_LENGTH = 40;
export const MAX_CUSTOMER_ADDRESS_LENGTH = 180;

const ARABIC_LETTER_GLOBAL = /[\u0621-\u063A\u0641-\u064A\u0671]/g;
const ARABIC_NAME_PATTERN = /^[\u0621-\u063A\u0641-\u064A\u0671\u064B-\u0652\s]+$/;
const ARABIC_ADDRESS_PATTERN = /^[\u0621-\u063A\u0641-\u064A\u0671\u064B-\u06520-9\u0660-\u0669\s]+$/;

export function isValidCustomerPhone(rawValue: string): boolean {
  const normalized = normalizeArabicNumerals(rawValue.trim());
  if (!normalized || !/^[+\d\s()-]+$/.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return false;
  // Reject obviously fake repeated trailing digits (e.g. 01000000000, 01111111111)
  if (/^(\d)\1{7}$/.test(digits.slice(-8))) return false;

  // Egyptian mobile: 010/011/012/015 + 8 digits (with optional 20 / 0020 prefix)
  if (/^(?:0|20|0020)1[0125]\d{8}$/.test(digits)) return true;
  // Egyptian landline: 02..09 + 7-8 digits (with optional 20 / 0020 prefix)
  if (/^(?:0|20|0020)[2-9]\d{7,8}$/.test(digits)) return true;
  // Non-Egypt international phone explicitly prefixed with + or 00
  const isInternational = normalized.startsWith("+") || normalized.startsWith("00");
  if (isInternational && !/^(?:20|0020)/.test(digits) && digits.length >= 10 && digits.length <= 15) {
    return true;
  }
  return false;
}

export function validateCustomerInfo(
  customer: CustomerCheckoutInfo,
  language: Language = "ar",
): CustomerValidationResult {
  const ar = language === "ar";
  const errors: Partial<Record<CustomerInfoField, string>> = {};
  const missingFields: CustomerInfoField[] = [];

  const trimmedName = customer.name.trim();
  const nameArabicLetters = (trimmedName.match(ARABIC_LETTER_GLOBAL) || []).length;
  if (!trimmedName) {
    missingFields.push("name");
    errors.name = ar ? "يرجى إدخال الاسم بالعربية" : "Please enter your name in Arabic";
  } else if (trimmedName.length > MAX_CUSTOMER_NAME_LENGTH) {
    missingFields.push("name");
    errors.name = ar
      ? `الاسم طويل جدًا (الحد الأقصى ${MAX_CUSTOMER_NAME_LENGTH} حرفًا)`
      : `Name is too long (maximum ${MAX_CUSTOMER_NAME_LENGTH} characters)`;
  } else if (!ARABIC_NAME_PATTERN.test(trimmedName)) {
    missingFields.push("name");
    errors.name = ar
      ? "يرجى كتابة الاسم بالعربية فقط بدون أرقام أو رموز"
      : "Please enter your name in Arabic letters only (no numbers or symbols)";
  } else if (nameArabicLetters < 2) {
    missingFields.push("name");
    errors.name = ar ? "يجب أن يحتوي الاسم على حرفين عربيين على الأقل" : "Name must be at least 2 Arabic letters";
  }

  const trimmedPhone = customer.phone.trim();
  if (!trimmedPhone) {
    missingFields.push("phone");
    errors.phone = ar ? "يرجى إدخال رقم الهاتف" : "Please enter your phone number";
  } else if (!isValidCustomerPhone(trimmedPhone)) {
    missingFields.push("phone");
    errors.phone = ar
      ? "يرجى إدخال رقم هاتف مصري صحيح (مثال: 01012345678)"
      : "Please enter a valid phone number (e.g. 01012345678)";
  }

  if (customer.orderType === "delivery") {
    const trimmedAddress = customer.address.trim();
    const addressArabicLetters = (trimmedAddress.match(ARABIC_LETTER_GLOBAL) || []).length;
    if (!trimmedAddress) {
      missingFields.push("address");
      errors.address = ar ? "يرجى إدخال عنوان التوصيل بالعربية" : "Please enter your delivery address in Arabic";
    } else if (trimmedAddress.length > MAX_CUSTOMER_ADDRESS_LENGTH) {
      missingFields.push("address");
      errors.address = ar
        ? `العنوان طويل جدًا (الحد الأقصى ${MAX_CUSTOMER_ADDRESS_LENGTH} حرفًا)`
        : `Address is too long (maximum ${MAX_CUSTOMER_ADDRESS_LENGTH} characters)`;
    } else if (!ARABIC_ADDRESS_PATTERN.test(trimmedAddress)) {
      missingFields.push("address");
      errors.address = ar
        ? "يرجى كتابة العنوان بالعربية فقط بدون رموز (الأرقام مسموحة للعمارة والدور)"
        : "Please enter the address in Arabic only without symbols (numbers allowed for building/floor)";
    } else if (trimmedAddress.length < 6 || addressArabicLetters < 4) {
      missingFields.push("address");
      errors.address = ar
        ? "يرجى كتابة عنوان واضح بالعربية (الشارع والمعلم القريب)"
        : "Please enter a clear delivery address in Arabic (street & landmark)";
    }
  }

  return {
    valid: missingFields.length === 0,
    missingFields,
    errors,
  };
}

export function isCustomerInfoComplete(customer: CustomerCheckoutInfo): boolean {
  return validateCustomerInfo(customer).valid;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function isValidChoiceQuantities(
  quantities: unknown,
  choiceIndexes: number[],
): boolean {
  if (quantities === undefined) return true;
  if (!quantities || typeof quantities !== "object" || Array.isArray(quantities)) return false;
  const selected = new Set(choiceIndexes);
  return Object.entries(quantities as Record<string, unknown>).every(([key, value]) => {
    if (!/^\d+$/.test(key)) return false;
    const idx = Number(key);
    return (
      selected.has(idx) &&
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= MAX_EXTRA_QUANTITY
    );
  });
}

function isValidChoiceList(choices: unknown): choices is CartChoice[] {
  return Array.isArray(choices) && choices.every((choice) =>
    choice && typeof choice === "object" &&
    Number.isInteger((choice as CartChoice).groupIndex) &&
    Array.isArray((choice as CartChoice).choiceIndexes) &&
    (choice as CartChoice).choiceIndexes.every(Number.isInteger) &&
    isValidChoiceQuantities((choice as CartChoice).choiceQuantities, (choice as CartChoice).choiceIndexes));
}

function isCartOfferItem(item: unknown): item is CartOfferItem {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Partial<CartOfferItem>;
  return typeof candidate.productId === "string" &&
    typeof candidate.quantity === "number" &&
    isValidChoiceList(candidate.choices) &&
    typeof candidate.note === "string";
}

function isOptionalLocalizedText(value: unknown): value is LocalizedText | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<LocalizedText>;
  return typeof candidate.ar === "string" && typeof candidate.en === "string";
}

function isCartLine(line: unknown): line is CartLine {
  if (!line || typeof line !== "object") return false;
  const item = line as Partial<CartLine>;
  return typeof item.id === "string" && typeof item.productId === "string" &&
    isOptionalLocalizedText(item.productName) &&
    typeof item.quantity === "number" && typeof item.note === "string" &&
    isValidChoiceList(item.choices) &&
    (item.offerId === undefined || typeof item.offerId === "string") &&
    isOptionalLocalizedText(item.offerTitle) &&
    isOptionalLocalizedText(item.offerDescription) &&
    (item.offerBundleId === undefined || typeof item.offerBundleId === "string") &&
    (item.offerItemIndex === undefined || Number.isInteger(item.offerItemIndex)) &&
    (item.offerItems === undefined || (Array.isArray(item.offerItems) && item.offerItems.every(isCartOfferItem)));
}

export function isPackedOfferLine(line: CartLine): boolean {
  return Boolean(line.offerId && Array.isArray(line.offerItems));
}

export function choiceSignature(choices: CartChoice[]): string {
  return JSON.stringify(choices.filter((choice) => choice.choiceIndexes.length)
    .map((choice) => ({
      groupIndex: choice.groupIndex,
      choices: [...choice.choiceIndexes]
        .sort((a, b) => a - b)
        .map((index) => [index, getChoiceQuantity(choice, index)]),
    }))
    .sort((a, b) => a.groupIndex - b.groupIndex));
}

export function maxOfferQuantity(items: ReadonlyArray<{ quantity: number }>): number {
  if (!items.length) return 99;
  const limits = items.map((item) => Math.floor(1000 / Math.max(0.01, item.quantity)));
  return Math.max(1, Math.min(99, ...limits));
}

function checkoutLineCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + (isPackedOfferLine(line) ? Math.max(1, line.offerItems!.length) : 1), 0);
}

function migrateLegacyBundles(lines: CartLine[]): CartLine[] {
  const result: CartLine[] = [];
  const consumedBundles = new Set<string>();

  for (const line of lines) {
    if (line.offerBundleId && line.offerId && !line.offerItems) {
      if (consumedBundles.has(line.offerBundleId)) continue;
      consumedBundles.add(line.offerBundleId);
      const grouped = lines
        .filter((candidate) => candidate.offerBundleId === line.offerBundleId && candidate.offerId === line.offerId)
        .sort((a, b) => (a.offerItemIndex ?? 0) - (b.offerItemIndex ?? 0));
      result.push({
        id: grouped[0].id,
        productId: line.offerId,
        quantity: 1,
        choices: [],
        note: "",
        offerId: line.offerId,
        offerItems: grouped.map((entry) => ({
          productId: entry.productId,
          quantity: entry.quantity,
          choices: entry.choices,
          note: entry.note,
        })),
      });
      continue;
    }
    result.push(line);
  }
  return result;
}

export function readCart(): CartLine[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return migrateLegacyBundles(value.filter(isCartLine));
  } catch { return []; }
}

export function writeCart(lines: CartLine[]): void {
  localStorage.setItem(KEY, JSON.stringify(lines));
}

export function addProductToCart(lines: CartLine[], incoming: CartLine): CartLine[] {
  const incomingSig = choiceSignature(incoming.choices);
  const incomingNote = incoming.note.trim();
  const matchIndex = lines.findIndex((line) =>
    !line.offerId && !line.offerItems &&
    line.productId === incoming.productId &&
    choiceSignature(line.choices) === incomingSig &&
    line.note.trim() === incomingNote,
  );

  if (matchIndex !== -1) {
    const existing = lines[matchIndex];
    const nextQuantity = Math.min(1000, round2(existing.quantity + incoming.quantity));
    const updated = { ...existing, quantity: nextQuantity };
    return [updated, ...lines.filter((_, index) => index !== matchIndex)];
  }

  if (checkoutLineCount(lines) + 1 > MAX_CHECKOUT_LINES) {
    throw new Error("Cart can contain at most 30 items");
  }
  return [{ ...incoming, note: incomingNote }, ...lines];
}

function offerItemsSignature(items: ReadonlyArray<{ productId: string; quantity: number; choices: CartChoice[] }>): string {
  return JSON.stringify(items.map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    choices: choiceSignature(item.choices),
  })));
}

export function addOfferToCart(lines: CartLine[], offer: Offer): CartLine[] {
  const isStandalone = offer.items.length === 0;
  if (isStandalone && !(offer.offerTotal > 0)) throw new Error("Offer has no items");

  const nextOfferItems: CartOfferItem[] = offer.items.map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    choices: item.choices.map((choice) => ({ groupIndex: choice.groupIndex, choiceIndexes: [...choice.choiceIndexes] })),
    note: item.note,
  }));

  const targetSig = offerItemsSignature(nextOfferItems);
  const existingIndex = lines.findIndex((line) =>
    isPackedOfferLine(line) &&
    line.offerId === offer._id &&
    offerItemsSignature(line.offerItems!) === targetSig,
  );

  if (existingIndex !== -1) {
    const limit = maxOfferQuantity(nextOfferItems);
    const existing = lines[existingIndex];
    const updated = { ...existing, quantity: Math.min(limit, existing.quantity + 1) };
    return [updated, ...lines.filter((_, index) => index !== existingIndex)];
  }

  if (checkoutLineCount(lines) + Math.max(1, offer.items.length) > MAX_CHECKOUT_LINES) {
    throw new Error("Cart can contain at most 30 items");
  }

  return [
    {
      id: crypto.randomUUID(),
      productId: offer._id,
      quantity: 1,
      choices: [],
      note: "",
      offerId: offer._id,
      offerTitle: { ar: offer.title.ar || "", en: offer.title.en || "" },
      offerDescription: { ar: offer.description?.ar || "", en: offer.description?.en || "" },
      offerItems: nextOfferItems,
    },
    ...lines,
  ];
}

export function updateOfferQuantity(lines: CartLine[], lineId: string, quantity: number): CartLine[] {
  if (!Number.isInteger(quantity) || quantity < 1) return lines;
  return lines.map((line) => {
    if (line.id !== lineId || !isPackedOfferLine(line)) return line;
    const clamped = Math.min(maxOfferQuantity(line.offerItems!), quantity);
    return { ...line, quantity: clamped };
  });
}

export function removeCartLine(lines: CartLine[], id: string): CartLine[] {
  const selected = lines.find((line) => line.id === id);
  return selected?.offerBundleId
    ? lines.filter((line) => line.offerBundleId !== selected.offerBundleId)
    : lines.filter((line) => line.id !== id);
}

function matchesPackedOffer(items: CartOfferItem[], offer: Offer): boolean {
  return items.length === offer.items.length && offerItemsSignature(items) === offerItemsSignature(offer.items);
}

export function lineUnitPrice(line: CartLine, product: Product): number {
  const variantGroups = product.variantGroups || [];
  const delta = line.choices.reduce((total, selection) => {
    if (selection.groupIndex >= variantGroups.length) return total;
    return total + selection.choiceIndexes.reduce(
      (sum, index) => sum + (variantGroups[selection.groupIndex]?.choices[index]?.priceDelta || 0) * getChoiceQuantity(selection, index), 0,
    );
  }, 0);
  return round2(product.basePrice + delta);
}

export function lineExtrasTotal(line: CartLine, product: Product): number {
  const variantCount = (product.variantGroups || []).length;
  const extraGroups = product.extraGroups || [];
  const total = line.choices.reduce((sum, selection) => {
    const extraIdx = selection.groupIndex - variantCount;
    if (extraIdx < 0 || extraIdx >= extraGroups.length) return sum;
    return sum + selection.choiceIndexes.reduce(
      (part, index) => part + (extraGroups[extraIdx]?.choices[index]?.priceDelta || 0) * getChoiceQuantity(selection, index), 0,
    );
  }, 0);
  return round2(total);
}

export function linePrice(line: CartLine, product: Product): number {
  return round2(lineUnitPrice(line, product) * line.quantity + lineExtrasTotal(line, product));
}

export function updateCartLineExtraQuantity(
  lines: CartLine[],
  lineId: string,
  groupIndex: number,
  choiceIndex: number,
  nextQuantity: number,
): CartLine[] {
  const clamped = Number.isFinite(nextQuantity)
    ? Math.max(0, Math.min(MAX_EXTRA_QUANTITY, Math.floor(nextQuantity)))
    : 0;

  return lines.map((line) => {
    if (line.id !== lineId || isPackedOfferLine(line)) return line;
    const existingSelection = line.choices.find((c) => c.groupIndex === groupIndex);
    const otherChoices = line.choices.filter((c) => c.groupIndex !== groupIndex);
    const key = String(choiceIndex);

    if (clamped <= 0) {
      if (!existingSelection) return line;
      const nextIndexes = existingSelection.choiceIndexes.filter((idx) => idx !== choiceIndex);
      if (nextIndexes.length === 0) {
        return { ...line, choices: otherChoices };
      }
      const nextQuantities = { ...(existingSelection.choiceQuantities ?? {}) };
      delete nextQuantities[key];
      const hasQty = Object.keys(nextQuantities).length > 0;
      const nextSelection: CartChoice = {
        groupIndex,
        choiceIndexes: nextIndexes,
        ...(hasQty ? { choiceQuantities: nextQuantities } : {}),
      };
      return {
        ...line,
        choices: [...otherChoices, nextSelection].sort((a, b) => a.groupIndex - b.groupIndex),
      };
    }

    const baseIndexes = existingSelection ? existingSelection.choiceIndexes : [];
    const nextIndexes = baseIndexes.includes(choiceIndex) ? baseIndexes : [...baseIndexes, choiceIndex];
    const nextQuantities = { ...(existingSelection?.choiceQuantities ?? {}) };
    if (clamped > 1) nextQuantities[key] = clamped;
    else delete nextQuantities[key];
    const hasQty = Object.keys(nextQuantities).length > 0;
    const nextSelection: CartChoice = {
      groupIndex,
      choiceIndexes: nextIndexes,
      ...(hasQty ? { choiceQuantities: nextQuantities } : {}),
    };
    return {
      ...line,
      choices: [...otherChoices, nextSelection].sort((a, b) => a.groupIndex - b.groupIndex),
    };
  });
}

export function cartItemCount(lines: CartLine[], products: Product[] = []): number {
  const productsById = new Map(products.map((p) => [p._id, p]));
  let total = 0;
  for (const line of lines) {
    if (isPackedOfferLine(line)) {
      total += Math.max(1, Math.round(line.quantity));
      continue;
    }
    const product = productsById.get(line.productId);
    const isKg = product?.salesUnit === "kg" || !Number.isInteger(line.quantity);
    if (isKg) {
      total += 1;
    } else {
      total += Math.max(1, Math.round(line.quantity));
    }
  }
  return total;
}

export function cartLinePrice(line: CartLine, product: Product | undefined, offers: Offer[] = []): number {
  if (isPackedOfferLine(line)) {
    const offer = offers.find((item) => item._id === line.offerId);
    return offer ? round2(offer.offerTotal * line.quantity) : 0;
  }
  return product ? linePrice(line, product) : 0;
}

function isProductSelectionValid(
  product: Product | undefined,
  quantity: number,
  choices: CartChoice[],
): boolean {
  if (!product || !product.available) return false;
  const unit = product.salesUnit || "piece";
  const options = [...(product.variantGroups || []), ...(product.extraGroups || [])];
  if (!isValidQuantity(quantity, unit)) return false;
  return choices.every((selection) => {
    const group = options[selection.groupIndex];
    if (!group || !Number.isInteger(selection.groupIndex)) return false;
    if (group.type !== "multi" && selection.choiceIndexes.length > 1) return false;
    if (!isValidChoiceQuantities(selection.choiceQuantities, selection.choiceIndexes)) return false;
    if (
      group.type !== "multi" &&
      selection.choiceIndexes.some((index) => getChoiceQuantity(selection, index) !== 1)
    ) {
      return false;
    }
    return selection.choiceIndexes.every((index) => Number.isInteger(index) && index >= 0 && index < group.choices.length);
  }) && options.every((group, index) => !group.required || choices.some((selection) => selection.groupIndex === index && selection.choiceIndexes.length));
}

function pickLocalizedLabel(text: LocalizedText | undefined, language: Language): string {
  if (!text) return "";
  return text[language]?.trim() || text.ar?.trim() || text.en?.trim() || "";
}

export function reconcileCart(lines: CartLine[], products: Product[], offers: Offer[] = [], language: Language = "ar"): { lines: CartLine[]; issues: string[] } {
  const issues: string[] = [];
  const valid: CartLine[] = [];

  for (const line of lines) {
    if (isPackedOfferLine(line)) {
      const offer = offers.find((item) => item._id === line.offerId);
      const validOfferQty = Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= maxOfferQuantity(line.offerItems!);
      const allItemsValid = Boolean(
        offer &&
        validOfferQty &&
        matchesPackedOffer(line.offerItems!, offer) &&
        (line.offerItems!.length === 0
          ? offer.offerTotal > 0
          : line.offerItems!.every((item) => {
              const product = products.find((p) => p._id === item.productId);
              return isProductSelectionValid(product, round2(item.quantity * line.quantity), item.choices);
            })),
      );
      if (!allItemsValid) {
        const offerName = pickLocalizedLabel(offer?.title, language) || pickLocalizedLabel(line.offerTitle, language);
        issues.push(language === "ar"
          ? (offerName
            ? `العرض «${offerName}» لم يعد متاحًا أو تم تعديله. احذفه من السلة للمتابعة.`
            : "أحد العروض الخاصة في السلة لم يعد متاحًا أو تم تعديله. احذفه من السلة للمتابعة.")
          : (offerName
            ? `The offer "${offerName}" has changed or ended. Remove it from your cart to continue.`
            : "A special offer in your cart has changed or ended. Remove it from your cart to continue."));
        continue;
      }
      valid.push(line);
      continue;
    }

    if (line.offerId || line.offerBundleId || line.offerItemIndex !== undefined) {
      issues.push(language === "ar" ? "راجع بيانات العرض في السلة قبل إتمام الطلب." : "Review the offer in your cart before ordering.");
      continue;
    }

    const product = products.find((item) => item._id === line.productId);
    if (!isProductSelectionValid(product, line.quantity, line.choices)) {
      const productName = pickLocalizedLabel(product?.name, language) || pickLocalizedLabel(line.productName, language);
      issues.push(language === "ar"
        ? (productName
          ? `الصنف «${productName}» لم يعد متاحًا أو تغيّرت خياراته. راجعه قبل إتمام الطلب.`
          : "أحد الأصناف في السلة لم يعد متاحًا. احذفه للمتابعة.")
        : (productName
          ? `"${productName}" is no longer available or its options changed. Review it before ordering.`
          : "An item in your cart is no longer available. Remove it to continue."));
      continue;
    }
    valid.push(line);
  }

  return { lines: valid, issues };
}

export function cartTotal(lines: CartLine[], products: Product[], offers: Offer[] = []): number {
  return round2(lines.reduce((total, line) => {
    if (isPackedOfferLine(line)) {
      const offer = offers.find((item) => item._id === line.offerId);
      return total + (offer && matchesPackedOffer(line.offerItems!, offer) ? round2(offer.offerTotal * line.quantity) : 0);
    }
    const product = products.find((item) => item._id === line.productId);
    return total + (product ? linePrice(line, product) : 0);
  }, 0));
}

function combineNotes(baseNote: string, extraNote: string): string {
  const a = baseNote.trim();
  const b = extraNote.trim();
  if (a && b) return `${a} - ${b}`.slice(0, 500);
  return (a || b).slice(0, 500);
}

function normalizeCustomerPayload(customer?: CustomerCheckoutInfo) {
  if (!customer) return undefined;
  const orderType = customer.orderType === "pickup" ? "pickup" : "delivery";
  const name = customer.name.trim().slice(0, 100);
  const phone = customer.phone.trim().slice(0, 30);
  const address = orderType === "delivery" ? customer.address.trim().slice(0, 300) : "";
  const branch = orderType === "pickup" ? customer.branch.trim().slice(0, 120) : "";
  if (orderType === "delivery" && !name && !phone && !address) return undefined;
  return { orderType, name, phone, address, branch };
}

export function buildOrderPayload(
  lines: CartLine[],
  locale: Language,
  attemptId: string,
  customer?: CustomerCheckoutInfo,
  orderNote?: string,
) {
  const items = lines.flatMap((line) => {
    if (isPackedOfferLine(line)) {
      if (line.offerItems!.length === 0) {
        return [{
          productId: line.offerId!,
          quantity: line.quantity,
          choices: [],
          note: line.note.trim(),
          offerId: line.offerId!,
        }];
      }
      return line.offerItems!.map((item) => ({
        productId: item.productId,
        quantity: round2(item.quantity * line.quantity),
        choices: item.choices,
        note: combineNotes(item.note, line.note),
        offerId: line.offerId!,
      }));
    }
    return [{
      productId: line.productId,
      quantity: line.quantity,
      choices: line.choices,
      note: line.note,
      ...(line.offerId ? { offerId: line.offerId } : {}),
    }];
  });

  const normalizedCustomer = normalizeCustomerPayload(customer);
  const trimmedOrderNote = typeof orderNote === "string" ? orderNote.trim().slice(0, 500) : "";
  return {
    attemptId,
    locale,
    items,
    ...(normalizedCustomer ? { customer: normalizedCustomer } : {}),
    ...(trimmedOrderNote ? { orderNote: trimmedOrderNote } : {}),
  };
}

export function getCheckoutAttempt(
  lines: CartLine[],
  products: Product[] = [],
  offers: Offer[] = [],
  customer?: CustomerCheckoutInfo,
  orderNote?: string,
): string {
  const signature = JSON.stringify({
    lines,
    customer: normalizeCustomerPayload(customer) ?? null,
    orderNote: typeof orderNote === "string" ? orderNote.trim().slice(0, 500) : "",
    prices: lines.flatMap((line) => {
      const ids = isPackedOfferLine(line) ? line.offerItems!.map((item) => item.productId) : [line.productId];
      return ids.map((id) => {
        const product = products.find((item) => item._id === id);
        return product ? {
          id: product._id, basePrice: product.basePrice, available: product.available,
          salesUnit: product.salesUnit, variantGroups: product.variantGroups, extraGroups: product.extraGroups,
        } : null;
      });
    }),
    offers: offers.filter((offer) => lines.some((line) => line.offerId === offer._id)).map((offer) => ({
      id: offer._id, items: offer.items, discount: offer.discount, offerTotal: offer.offerTotal,
    })),
  });
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(ATTEMPT_KEY) || "null");
    if (saved && typeof saved === "object" && "signature" in saved && "id" in saved &&
      saved.signature === signature && typeof saved.id === "string") return saved.id;
  } catch { /* Use a new attempt. */ }
  const id = crypto.randomUUID();
  localStorage.setItem(ATTEMPT_KEY, JSON.stringify({ signature, id }));
  return id;
}

export function clearCheckoutAttempt(): void {
  try {
    localStorage.removeItem(ATTEMPT_KEY);
  } catch {
    /* Ignore storage errors. */
  }
}
