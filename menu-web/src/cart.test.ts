import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Offer, Product } from "./types";
import {
  addOfferToCart,
  addProductToCart,
  buildOrderPayload,
  cartItemCount,
  cartTotal,
  clearCheckoutAttempt,
  getCheckoutAttempt,
  isCustomerInfoComplete,
  readCart,
  reconcileCart,
  removeCartLine,
  updateCartLineExtraQuantity,
  updateOfferQuantity,
  validateCustomerInfo,
  writeCart,
} from "./cart";

const product = (overrides: Partial<Product> = {}): Product => ({
  _id: "p1", categoryId: "c1", name: { ar: "بقلاوة", en: "Baklava" },
  description: { ar: "", en: "" }, basePrice: 200, salesUnit: "kg",
  available: true, featured: false, tags: [], extraGroups: [], variantGroups: [],
  ...overrides,
});

const offer = (overrides: Partial<Offer> = {}): Offer => ({
  _id: "o1", title: { ar: "عرض الصباح", en: "Morning offer" },
  description: { ar: "", en: "" }, badge: { ar: "وفر", en: "Save" }, image: "/products/seasonal-offers.jpg",
  discount: { type: "fixed", value: 25 }, validFrom: null, validTo: null,
  sortOrder: 0, regularTotal: 200, discountAmount: 25, offerTotal: 175,
  items: [
    { productId: "p1", productName: { ar: "بقلاوة", en: "Baklava" }, salesUnit: "kg", quantity: 0.5, choices: [], choiceLabels: [], note: "mixed", unitPrice: 200, regularLineTotal: 100, discountAmount: 12.5, lineTotal: 87.5 },
    { productId: "p2", productName: { ar: "كيك", en: "Cake" }, salesUnit: "piece", quantity: 1, choices: [], choiceLabels: [], note: "", unitPrice: 100, regularLineTotal: 100, discountAmount: 12.5, lineTotal: 87.5 },
  ],
  ...overrides,
});

describe("local cart", () => {
  let data: Record<string, string>;
  beforeEach(() => {
    data = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => { data[key] = value; },
      removeItem: (key: string) => { delete data[key]; },
    });
  });

  it("persists a half-kilo line with its preparation note", () => {
    const lines = [{ id: "a", productId: "p1", quantity: 0.5, choices: [], note: "ربع فستق وربع سادة" }];
    writeCart(lines);
    expect(readCart()).toEqual(lines);
    expect(cartTotal(readCart(), [product()])).toBe(100);
  });

  it("merges quantity when adding the same product with identical choices and note, while keeping distinct notes or choices separate", () => {
    let lines = addProductToCart([], { id: "1", productId: "p1", quantity: 0.5, choices: [], note: "فستق" });
    lines = addProductToCart(lines, { id: "2", productId: "p1", quantity: 0.25, choices: [], note: " فستق " });
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(0.75);

    // Different note creates a separate line
    lines = addProductToCart(lines, { id: "3", productId: "p1", quantity: 0.5, choices: [], note: "سادة" });
    expect(lines).toHaveLength(2);

    // Different choice creates a separate line
    lines = addProductToCart(lines, { id: "4", productId: "p1", quantity: 1, choices: [{ groupIndex: 0, choiceIndexes: [0] }], note: "فستق" });
    expect(lines).toHaveLength(3);
  });

  it("recovers from malformed storage", () => {
    data["waleed-menu-cart-v1"] = "not JSON";
    expect(readCart()).toEqual([]);
  });

  it("uses current prices and rejects stale selections", () => {
    const lines = [{ id: "a", productId: "p1", quantity: 1, choices: [{ groupIndex: 0, choiceIndexes: [0] }], note: "" }];
    expect(reconcileCart(lines, [product()]).lines).toEqual([]);
    expect(reconcileCart(lines, [product()]).issues).toHaveLength(1);
    expect(cartTotal([{ ...lines[0], choices: [] }], [product({ basePrice: 240 })])).toBe(240);
  });

  it("rejects fractional pieces and unavailable products", () => {
    const lines = [{ id: "a", productId: "p1", quantity: 0.5, choices: [], note: "" }];
    expect(reconcileCart(lines, [product({ salesUnit: "piece" })]).lines).toEqual([]);
    expect(reconcileCart(lines, [product({ available: false })]).lines).toEqual([]);
  });

  it("keeps kilo quantities such as 0.3 and 1.1, while rejecting extra precision", () => {
    for (const quantity of [0.3, 1.1, 1.3, 0.25]) {
      const line = { id: "a", productId: "p1", quantity, choices: [], note: "" };
      expect(reconcileCart([line], [product()]).lines).toEqual([line]);
    }
    const invalid = { id: "b", productId: "p1", quantity: 0.001, choices: [], note: "" };
    expect(reconcileCart([invalid], [product()]).lines).toEqual([]);
  });

  it("adds selected size delta per unit", () => {
    const withSize = product({ basePrice: 50, salesUnit: "piece", variantGroups: [{ name: { ar: "حجم", en: "Size" }, type: "single", required: true, choices: [{ name: { ar: "كبير", en: "Large" }, priceDelta: 10 }] }] });
    expect(cartTotal([{ id: "a", productId: "p1", quantity: 2, choices: [{ groupIndex: 0, choiceIndexes: [0] }], note: "" }], [withSize])).toBe(120);
  });

  it("prices editable extra quantities, separates distinct extra quantities when merging, and validates choiceQuantities", () => {
    const withExtras = product({
      basePrice: 100,
      salesUnit: "piece",
      variantGroups: [
        { name: { ar: "الحجم", en: "Size" }, type: "single", required: true, choices: [{ name: { ar: "وسط", en: "Medium" }, priceDelta: 20 }] },
      ],
      extraGroups: [
        {
          name: { ar: "إضافات", en: "Extras" },
          type: "multi",
          required: false,
          choices: [
            { name: { ar: "صوص شوكولاتة", en: "Chocolate" }, priceDelta: 10 },
            { name: { ar: "مكسرات", en: "Nuts" }, priceDelta: 15 },
          ],
        },
      ],
    });

    const lineA = {
      id: "a",
      productId: "p1",
      quantity: 2,
      choices: [
        { groupIndex: 0, choiceIndexes: [0] },
        { groupIndex: 1, choiceIndexes: [0, 1], choiceQuantities: { "0": 3, "1": 2 } },
      ],
      note: "",
    };
    // Independent extras: (100 base + 20 Medium) * 2 + (10*3 Chocolate + 15*2 Nuts) = 240 + 60 = 300
    expect(cartTotal([lineA], [withExtras])).toBe(300);
    expect(reconcileCart([lineA], [withExtras]).lines).toHaveLength(1);

    // Editing an extra directly inside the cart updates quantity & total independently
    const edited = updateCartLineExtraQuantity([lineA], "a", 1, 0, 4);
    expect(cartTotal(edited, [withExtras])).toBe(310); // 240 + 40 + 30
    const removedExtra = updateCartLineExtraQuantity(edited, "a", 1, 1, 0);
    expect(cartTotal(removedExtra, [withExtras])).toBe(280); // 240 + 40

    // Total cart item count sums piece quantities (e.g. 3 cakes + 2 drinks = 5) and counts kg lines as 1
    expect(
      cartItemCount(
        [
          { id: "c1", productId: "p1", quantity: 3, choices: [], note: "" },
          { id: "c2", productId: "p2", quantity: 2, choices: [], note: "" },
          { id: "c3", productId: "p3", quantity: 0.5, choices: [], note: "" },
        ],
        [
          product({ _id: "p1", salesUnit: "piece" }),
          product({ _id: "p2", salesUnit: "piece" }),
          product({ _id: "p3", salesUnit: "kg" }),
        ],
      ),
    ).toBe(6);

    // Same extra quantities merge; different extra quantities stay separate
    let merged = addProductToCart([lineA], { ...lineA, id: "b", quantity: 1 });
    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(3);

    merged = addProductToCart(merged, {
      ...lineA,
      id: "c",
      quantity: 1,
      choices: [
        { groupIndex: 0, choiceIndexes: [0] },
        { groupIndex: 1, choiceIndexes: [0, 1], choiceQuantities: { "0": 1, "1": 2 } },
      ],
    });
    expect(merged).toHaveLength(2);

    // Invalid quantity on single-select group is rejected
    const invalidSingleQty = {
      id: "bad",
      productId: "p1",
      quantity: 1,
      choices: [{ groupIndex: 0, choiceIndexes: [0], choiceQuantities: { "0": 2 } }],
      note: "",
    };
    expect(reconcileCart([invalidSingleQty], [withExtras]).lines).toEqual([]);
  });

  it("sends only identifiers, selections, quantities and notes to checkout", () => {
    expect(buildOrderPayload([{ id: "local", productId: "p1", quantity: 0.5, choices: [], note: "مكسرات" }], "ar", "attempt-1")).toEqual({
      attemptId: "attempt-1", locale: "ar", items: [{ productId: "p1", quantity: 0.5, choices: [], note: "مكسرات" }],
    });
  });

  it("reuses a checkout attempt for the same cart after closing and reopening, and generates a fresh one after clearing", () => {
    const lines = [{ id: "a", productId: "p1", quantity: 1, choices: [], note: "" }];
    const first = getCheckoutAttempt(lines);
    expect(getCheckoutAttempt(lines)).toBe(first);
    expect(getCheckoutAttempt([{ ...lines[0], note: "بدون سكر" }])).not.toBe(first);
    const beforeClear = getCheckoutAttempt(lines);
    clearCheckoutAttempt();
    expect(getCheckoutAttempt(lines)).not.toBe(beforeClear);
  });

  it("starts a new checkout attempt when the current menu price changes", () => {
    const lines = [{ id: "a", productId: "p1", quantity: 1, choices: [], note: "" }];
    const first = getCheckoutAttempt(lines, [product({ basePrice: 200 })]);
    expect(getCheckoutAttempt(lines, [product({ basePrice: 240 })])).not.toBe(first);
  });

  it("packs an offer as one cart item, increments offer quantity when re-added or stepped, and scales checkout items", () => {
    let lines = addOfferToCart([], offer());
    expect(lines).toHaveLength(1);
    expect(lines[0].offerId).toBe("o1");
    expect(lines[0].quantity).toBe(1);

    // Adding the same offer again increments quantity instead of creating a duplicate card
    lines = addOfferToCart(lines, offer());
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);

    // Stepping quantity to 3x scales total and checkout items cleanly
    lines = updateOfferQuantity(lines, lines[0].id, 3);
    expect(lines[0].quantity).toBe(3);

    const products = [product(), product({ _id: "p2", salesUnit: "piece", basePrice: 100 })];
    expect(cartTotal(lines, products, [offer()])).toBe(525); // 175 * 3
    expect(buildOrderPayload(lines, "en", "attempt-offer-3x").items).toEqual([
      { productId: "p1", quantity: 1.5, choices: [], note: "mixed", offerId: "o1" },
      { productId: "p2", quantity: 3, choices: [], note: "", offerId: "o1" },
    ]);
  });

  it("shows the offer total alongside normal items and removes the packed offer cleanly", () => {
    const packed = addOfferToCart([], offer());
    const normal = { id: "normal", productId: "p1", quantity: 1, choices: [], note: "" };
    const products = [product(), product({ _id: "p2", salesUnit: "piece", basePrice: 100 })];
    expect(cartTotal([...packed, normal], products, [offer()])).toBe(375);
    expect(removeCartLine([...packed, normal], packed[0].id)).toEqual([normal]);
  });

  it("blocks checkout of an expired or altered offer while allowing note edits on the packed offer", () => {
    const packed = addOfferToCart([], offer());
    const products = [product(), product({ _id: "p2", salesUnit: "piece", basePrice: 100 })];
    expect(reconcileCart([{ ...packed[0], note: "extra nuts" }], products, [offer()]).lines).toHaveLength(1);
    expect(reconcileCart(packed, products, []).lines).toEqual([]);
    const enResult = reconcileCart(packed, products, [], "en");
    expect(enResult.issues[0]).toContain("Morning offer");
    expect(enResult.issues[0]).toContain("has changed or ended");
    expect(enResult.issues[0]).not.toContain("o1");

    const arResult = reconcileCart(packed, products, [], "ar");
    expect(arResult.issues[0]).toContain("عرض الصباح");
    expect(arResult.issues[0]).not.toContain("o1");

    // Even a legacy stored cart line without offerTitle never leaks the raw MongoDB ObjectId
    const legacyPacked = [{ ...packed[0], offerId: "6b0a5e64656955425b30fc2b", productId: "6b0a5e64656955425b30fc2b", offerTitle: undefined }];
    const legacyAr = reconcileCart(legacyPacked, products, [], "ar");
    expect(legacyAr.issues[0]).not.toContain("6b0a5e64656955425b30fc2b");
    expect(legacyAr.issues[0]).toContain("العروض");
  });

  it("renews checkout attempt when an offer price changes", () => {
    const packed = addOfferToCart([], offer());
    const first = getCheckoutAttempt(packed, [product()], [offer()]);
    const changed = { ...offer(), offerTotal: 170, discountAmount: 30 };
    expect(getCheckoutAttempt(packed, [product()], [changed])).not.toBe(first);
  });

  it("rejects an offer when any product inside it becomes unavailable", () => {
    const packed = addOfferToCart([], offer());
    const products = [product({ available: false }), product({ _id: "p2", salesUnit: "piece", basePrice: 100 })];
    const result = reconcileCart(packed, products, [offer()]);
    expect(result.lines).toEqual([]);
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it("keeps the 30-item checkout line limit when adding a new offer", () => {
    const normal = { id: "normal", productId: "p1", quantity: 1, choices: [], note: "" };
    expect(() => addOfferToCart(Array.from({ length: 29 }, (_, index) => ({ ...normal, id: String(index) })), offer())).toThrow();
  });

  it("places the most recently added item at the top of the cart", () => {
    let lines = addProductToCart([], { id: "first", productId: "p1", quantity: 1, choices: [], note: "" });
    lines = addProductToCart(lines, { id: "second", productId: "p2", quantity: 1, choices: [], note: "" });
    expect(lines[0].id).toBe("second");
    expect(lines[1].id).toBe("first");
    // Re-adding the older item moves it back to the top
    lines = addProductToCart(lines, { id: "third", productId: "p1", quantity: 1, choices: [], note: "" });
    expect(lines[0].productId).toBe("p1");
    expect(lines[0].quantity).toBe(2);
  });

  it("supports standalone custom-priced offers with no linked products in cart, reconciliation, and checkout payload", () => {
    const standalone = offer({
      _id: "standalone-offer-1",
      title: { ar: "بوكس العيد", en: "Eid Box" },
      description: { ar: "مجموعة حلويات خاصة", en: "Special sweets box" },
      customPrice: 350,
      originalPrice: 420,
      regularTotal: 420,
      discountAmount: 70,
      offerTotal: 350,
      items: [],
    });

    let lines = addOfferToCart([], standalone);
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(1);
    expect(lines[0].offerItems).toEqual([]);

    lines = addOfferToCart(lines, standalone);
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);

    const reconciled = reconcileCart(lines, [], [standalone]);
    expect(reconciled.issues).toEqual([]);
    expect(reconciled.lines).toHaveLength(1);
    expect(cartTotal(lines, [], [standalone])).toBe(700);

    const payload = buildOrderPayload(lines, "ar", "attempt-standalone");
    expect(payload.items).toEqual([
      { productId: "standalone-offer-1", quantity: 2, choices: [], note: "", offerId: "standalone-offer-1" },
    ]);
  });

  it("requires name, valid phone, and delivery address (or name + phone for pickup)", () => {
    const emptyDelivery = validateCustomerInfo({
      orderType: "delivery",
      name: "",
      phone: "",
      address: "",
      branch: "",
    }, "ar");
    expect(emptyDelivery.valid).toBe(false);
    expect(emptyDelivery.missingFields).toEqual(["name", "phone", "address"]);

    const shortPhone = validateCustomerInfo({
      orderType: "delivery",
      name: "أحمد",
      phone: "123",
      address: "شارع الجيش",
      branch: "",
    }, "en");
    expect(shortPhone.valid).toBe(false);
    expect(shortPhone.missingFields).toEqual(["phone"]);
    expect(shortPhone.errors.phone).toContain("valid phone");

    // Supports Arabic-Indic numerals in phone input & Arabic building/floor numbers in address
    const arabicDigitsDelivery = validateCustomerInfo({
      orderType: "delivery",
      name: "أحمد محمد",
      phone: "٠١٠١٢٣٤٥٦٧٨",
      address: "شارع الجيش عمارة 12 الدور 3 المنصورة",
      branch: "",
    }, "ar");
    expect(arabicDigitsDelivery.valid).toBe(true);
    expect(isCustomerInfoComplete({
      orderType: "delivery",
      name: "أحمد محمد",
      phone: "٠١٠١٢٣٤٥٦٧٨",
      address: "شارع الجيش عمارة 12 الدور 3 المنصورة",
      branch: "",
    })).toBe(true);

    // Pickup does not require an address, only Arabic name and valid phone
    const validPickup = validateCustomerInfo({
      orderType: "pickup",
      name: "سارة محمود",
      phone: "+20 100 123 4567",
      address: "",
      branch: "",
    }, "en");
    expect(validPickup.valid).toBe(true);
    expect(validPickup.missingFields).toEqual([]);

    // Rejects English names, names with numbers/symbols, and overly long names (> 40 chars)
    const englishName = validateCustomerInfo({
      orderType: "pickup",
      name: "Mohamed Nasr",
      phone: "01019267521",
      address: "",
      branch: "",
    }, "ar");
    expect(englishName.valid).toBe(false);
    expect(englishName.missingFields).toEqual(["name"]);

    const nameWithNumber = validateCustomerInfo({
      orderType: "pickup",
      name: "أحمد 5",
      phone: "01019267521",
      address: "",
      branch: "",
    }, "ar");
    expect(nameWithNumber.valid).toBe(false);
    expect(nameWithNumber.missingFields).toEqual(["name"]);

    const tooLongName = validateCustomerInfo({
      orderType: "pickup",
      name: "محمد عبد الرحمن عبد الله أحمد السيد ابراهيم محمود",
      phone: "01019267521",
      address: "",
      branch: "",
    }, "ar");
    expect(tooLongName.valid).toBe(false);
    expect(tooLongName.missingFields).toEqual(["name"]);

    // Rejects English or symbol-containing delivery addresses
    const englishAddress = validateCustomerInfo({
      orderType: "delivery",
      name: "أحمد حسن",
      phone: "01019267521",
      address: "El Geish Street Cairo",
      branch: "",
    }, "ar");
    expect(englishAddress.valid).toBe(false);
    expect(englishAddress.missingFields).toEqual(["address"]);

    const symbolAddress = validateCustomerInfo({
      orderType: "delivery",
      name: "أحمد حسن",
      phone: "01019267521",
      address: "شارع الجيش @#$!",
      branch: "",
    }, "ar");
    expect(symbolAddress.valid).toBe(false);
    expect(symbolAddress.missingFields).toEqual(["address"]);

    // Rejects numeric/symbol names, invalid Egyptian prefixes, repeated-digit fake numbers, and vague addresses
    const badNameAndPhone = validateCustomerInfo({
      orderType: "delivery",
      name: "12345",
      phone: "01912345678",
      address: "123",
      branch: "",
    }, "ar");
    expect(badNameAndPhone.valid).toBe(false);
    expect(badNameAndPhone.missingFields).toEqual(["name", "phone", "address"]);

    const repeatedDigitsPhone = validateCustomerInfo({
      orderType: "pickup",
      name: "محمد نصر",
      phone: "01000000000",
      address: "",
      branch: "",
    }, "ar");
    expect(repeatedDigitsPhone.valid).toBe(false);
    expect(repeatedDigitsPhone.missingFields).toEqual(["phone"]);

    const landlineDelivery = validateCustomerInfo({
      orderType: "delivery",
      name: "أحمد حسن",
      phone: "0502345678",
      address: "المنزلة شارع الجيش",
      branch: "",
    }, "ar");
    expect(landlineDelivery.valid).toBe(true);
  });
});
