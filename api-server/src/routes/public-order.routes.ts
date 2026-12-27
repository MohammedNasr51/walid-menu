import { Router } from "express";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { z } from "zod";
import { asyncHandler } from "../middleware/async-handler.ts";
import { getVisitorIpKey } from "../middleware/rate-limit-ip.ts";
import { Offer, Order, Product, Tenant } from "../models.ts";
import {
  applyOfferDiscountToLineTotals,
  normalizeChoiceSignature,
  normalizeOfferDiscount,
  priceOffer,
  type OfferDocumentLike,
} from "../offer-pricing.ts";
import {
  buildWhatsappUrl,
  generateOrderReference,
  isValidQuantityForUnit,
  normalizeLocalizedText,
  OrderValidationError,
  priceOrderItems,
  roundMoney,
  type OrderItemSnapshot,
  type PricedProduct,
  type RequestedOrderItem,
} from "../order-pricing.ts";
import { normalizeWhatsappNumber } from "./dashboard-order.routes.ts";
import {
  buildClosedOrderMessage,
  evaluateWorkingHours,
  normalizeDeliverySettings,
  normalizeWorkingHours,
} from "../working-hours.ts";

const choiceSelectionSchema = z.object({
  groupIndex: z.number().int().min(0),
  choiceIndexes: z.array(z.number().int().min(0)).max(50),
  choiceQuantities: z.record(z.string().regex(/^\d+$/), z.number().int().min(1).max(99)).optional(),
});

const orderItemSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.number().finite().positive().max(1000),
  choices: z.array(choiceSelectionSchema).max(30).default([]),
  note: z.string().max(500).default(""),
  offerId: z.string().trim().min(1).optional(),
});

const MAX_CUSTOMER_NAME_LENGTH = 40;
const MAX_CUSTOMER_ADDRESS_LENGTH = 180;
const ARABIC_LETTER_GLOBAL = /[\u0621-\u063A\u0641-\u064A\u0671]/g;
const ARABIC_CUSTOMER_NAME = /^[\u0621-\u063A\u0641-\u064A\u0671\u064B-\u0652\s]+$/;
const ARABIC_CUSTOMER_ADDRESS = /^[\u0621-\u063A\u0641-\u064A\u0671\u064B-\u06520-9\u0660-\u0669\s]+$/;

function normalizeCustomerPhone(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .trim();
}

function isValidCustomerPhone(raw: string): boolean {
  const normalized = normalizeCustomerPhone(raw);
  if (!normalized || !/^[+\d\s()-]+$/.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return false;
  if (/^(\d)\1{7}$/.test(digits.slice(-8))) return false;
  if (/^(?:0|20|0020)1[0125]\d{8}$/.test(digits)) return true;
  if (/^(?:0|20|0020)[2-9]\d{7,8}$/.test(digits)) return true;
  const isInternational = normalized.startsWith("+") || normalized.startsWith("00");
  return isInternational && !/^(?:20|0020)/.test(digits) && digits.length >= 10 && digits.length <= 15;
}

function assertValidCustomerInfo(
  customer: z.infer<typeof customerInfoSchema>,
  locale: "ar" | "en",
): void {
  if (!customer) return;
  const ar = locale === "ar";
  const name = customer.name.trim();
  const nameArabicLetters = (name.match(ARABIC_LETTER_GLOBAL) || []).length;
  if (!name) {
    throw new OrderValidationError(
      ar ? "يرجى إدخال الاسم بالعربية" : "Please enter your name in Arabic",
    );
  }
  if (name.length > MAX_CUSTOMER_NAME_LENGTH) {
    throw new OrderValidationError(
      ar
        ? `الاسم طويل جدًا (الحد الأقصى ${MAX_CUSTOMER_NAME_LENGTH} حرفًا)`
        : `Name is too long (maximum ${MAX_CUSTOMER_NAME_LENGTH} characters)`,
    );
  }
  if (!ARABIC_CUSTOMER_NAME.test(name) || nameArabicLetters < 2) {
    throw new OrderValidationError(
      ar
        ? "يرجى كتابة الاسم بالعربية فقط بدون أرقام أو رموز"
        : "Please enter your name in Arabic letters only (no numbers or symbols)",
    );
  }
  const phone = customer.phone.trim();
  if (!phone || !isValidCustomerPhone(phone)) {
    throw new OrderValidationError(
      ar ? "يرجى إدخال رقم هاتف مصري صحيح (مثال: 01012345678)" : "Please enter a valid phone number (e.g. 01012345678)",
    );
  }
  if (customer.orderType === "delivery") {
    const address = customer.address.trim();
    const addressArabicLetters = (address.match(ARABIC_LETTER_GLOBAL) || []).length;
    if (!address) {
      throw new OrderValidationError(
        ar ? "يرجى إدخال عنوان التوصيل بالعربية" : "Please enter your delivery address in Arabic",
      );
    }
    if (address.length > MAX_CUSTOMER_ADDRESS_LENGTH) {
      throw new OrderValidationError(
        ar
          ? `العنوان طويل جدًا (الحد الأقصى ${MAX_CUSTOMER_ADDRESS_LENGTH} حرفًا)`
          : `Address is too long (maximum ${MAX_CUSTOMER_ADDRESS_LENGTH} characters)`,
      );
    }
    if (!ARABIC_CUSTOMER_ADDRESS.test(address)) {
      throw new OrderValidationError(
        ar
          ? "يرجى كتابة العنوان بالعربية فقط بدون رموز (الأرقام مسموحة للعمارة والدور)"
          : "Please enter the address in Arabic only without symbols (numbers allowed for building/floor)",
      );
    }
    if (address.length < 6 || addressArabicLetters < 4) {
      throw new OrderValidationError(
        ar ? "يرجى كتابة عنوان واضح بالعربية (الشارع والمعلم القريب)" : "Please enter a clear delivery address in Arabic",
      );
    }
  }
}

const customerInfoSchema = z.object({
  orderType: z.enum(["delivery", "pickup"]).default("delivery"),
  name: z.string().trim().max(100).default(""),
  phone: z.string().trim().max(30).default(""),
  address: z.string().trim().max(300).default(""),
  branch: z.string().trim().max(120).default(""),
}).optional();

const createOrderSchema = z.object({
  attemptId: z.string().trim().min(1).max(128),
  locale: z.enum(["ar", "en"]).default("ar"),
  items: z.array(orderItemSchema).min(1).max(30),
  customer: customerInfoSchema,
  orderNote: z.string().trim().max(500).default(""),
});

const orderCheckoutLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getVisitorIpKey,
  message: { message: "Too many order requests, please try again later" },
});

const formatOrderResponse = (order: Record<string, any>) => ({
  orderId: String(order._id),
  reference: order.reference,
  total: order.total,
  whatsappUrl: order.whatsappUrl,
});

function applyActiveOfferDiscounts(
  requestedItems: RequestedOrderItem[],
  pricedItems: OrderItemSnapshot[],
  offersById: Map<string, OfferDocumentLike>,
  productsById: Map<string, PricedProduct>,
  now = new Date(),
): { items: OrderItemSnapshot[]; total: number } {
  const indexesByOffer = new Map<string, number[]>();
  requestedItems.forEach((item, index) => {
    if (!item.offerId) return;
    const list = indexesByOffer.get(item.offerId) ?? [];
    list.push(index);
    indexesByOffer.set(item.offerId, list);
  });

  if (indexesByOffer.size === 0) {
    return {
      items: pricedItems,
      total: roundMoney(pricedItems.reduce((sum, item) => sum + item.lineTotal, 0)),
    };
  }

  const updated = pricedItems.map((item) => ({ ...item }));

  for (const [offerId, lineIndexes] of indexesByOffer.entries()) {
    const offer = offersById.get(offerId);
    if (!offer) {
      throw new OrderValidationError("Selected offer is no longer active");
    }

    const evaluated = priceOffer(offer, productsById, now);
    if (evaluated.status !== "active") {
      throw new OrderValidationError("Selected offer is no longer active");
    }

    // Match submitted lines against exact positive integer multiples of the offer bundle.
    // Supports both scaled quantities (e.g. 3x offer => 3x each item's quantity) and repeated lines.
    const keyFor = (productId: string, choices: any[]) =>
      `${productId}|${normalizeChoiceSignature(choices)}`;

    const requiredQtyByKey = new Map<string, number>();
    for (const offerItem of evaluated.items) {
      const key = keyFor(offerItem.productId, offerItem.choices);
      requiredQtyByKey.set(key, roundMoney((requiredQtyByKey.get(key) ?? 0) + offerItem.quantity));
    }

    const submittedQtyByKey = new Map<string, number>();
    for (const idx of lineIndexes) {
      const reqItem = requestedItems[idx];
      const key = keyFor(reqItem.productId, reqItem.choices);
      if (!requiredQtyByKey.has(key)) {
        throw new OrderValidationError("Offer items do not match the active offer");
      }
      submittedQtyByKey.set(key, roundMoney((submittedQtyByKey.get(key) ?? 0) + reqItem.quantity));
    }

    let multiplier: number | null = null;
    for (const [key, reqQty] of requiredQtyByKey.entries()) {
      const subQty = submittedQtyByKey.get(key) ?? 0;
      if (subQty <= 0 || reqQty <= 0) {
        throw new OrderValidationError("Offer items do not match the active offer");
      }
      const ratio = Math.round(subQty / reqQty);
      if (ratio < 1 || Math.abs(subQty - roundMoney(reqQty * ratio)) > 1e-6) {
        throw new OrderValidationError("Offer items do not match the active offer");
      }
      if (multiplier === null) multiplier = ratio;
      else if (multiplier !== ratio) {
        throw new OrderValidationError("Offer items do not match the active offer");
      }
    }

    const bundleCount = multiplier ?? 1;
    const discount = normalizeOfferDiscount(offer.discount);
    const scaledDiscount =
      discount.type === "fixed"
        ? { type: "fixed" as const, value: roundMoney(discount.value * bundleCount) }
        : discount;

    const regularTotals = lineIndexes.map((idx) => updated[idx].regularLineTotal ?? updated[idx].lineTotal);
    const discounted = applyOfferDiscountToLineTotals(regularTotals, scaledDiscount);
    const offerTitle = normalizeLocalizedText(offer.title);

    lineIndexes.forEach((idx, pos) => {
      updated[idx] = {
        ...updated[idx],
        regularLineTotal: regularTotals[pos],
        discountAmount: discounted.lineDiscounts[pos],
        lineTotal: discounted.lineTotals[pos],
        offerId: offer._id,
        offerTitle,
        offerQuantity: bundleCount,
      };
    });
  }

  return {
    items: updated,
    total: roundMoney(updated.reduce((sum, item) => sum + item.lineTotal, 0)),
  };
}

export const publicOrderRouter = Router();

publicOrderRouter.post("/:slug/orders", orderCheckoutLimiter, asyncHandler(async (request, response) => {
  const parsed = createOrderSchema.parse(request.body);
  try {
    assertValidCustomerInfo(parsed.customer, parsed.locale);
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return void response.status(400).json({ message: error.message });
    }
    throw error;
  }

  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) {
    return void response.status(404).json({ message: "Restaurant not found" });
  }

  const existing = await Order.findOne({
    tenantId: tenant._id,
    attemptId: parsed.attemptId,
  }).lean();
  if (existing) {
    return void response.status(200).json(formatOrderResponse(existing));
  }

  const whatsappDigits = normalizeWhatsappNumber(
    typeof tenant.orderingWhatsapp === "string" ? tenant.orderingWhatsapp : "",
  );
  if (!whatsappDigits) {
    return void response.status(400).json({
      message: "WhatsApp ordering is not configured for this restaurant",
    });
  }

  const workingHoursStatus = evaluateWorkingHours(
    normalizeWorkingHours(tenant.workingHours as Record<string, unknown> | undefined),
  );
  if (!workingHoursStatus.isOpen) {
    return void response.status(403).json({
      code: "OUTSIDE_WORKING_HOURS",
      message: buildClosedOrderMessage(workingHoursStatus, parsed.locale),
      workingHours: workingHoursStatus,
    });
  }

  const uniqueProductIds = Array.from(new Set(parsed.items.map((item) => item.productId)));
  if (uniqueProductIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return void response.status(400).json({ message: "Invalid product ID" });
  }

  const uniqueOfferIds = Array.from(
    new Set(parsed.items.map((item) => item.offerId).filter((id): id is string => Boolean(id))),
  );
  if (uniqueOfferIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return void response.status(400).json({ message: "Invalid offer ID" });
  }

  const [products, offers] = await Promise.all([
    Product.find({
      _id: { $in: uniqueProductIds },
      tenantId: tenant._id,
      deletedAt: null,
    }).lean(),
    uniqueOfferIds.length > 0
      ? Offer.find({
          _id: { $in: uniqueOfferIds },
          tenantId: tenant._id,
        }).lean()
      : Promise.resolve([]),
  ]);

  const productsById = new Map<string, PricedProduct>(
    products.map((product) => [String(product._id), product as unknown as PricedProduct]),
  );
  const offersById = new Map<string, OfferDocumentLike>(
    (offers as unknown as OfferDocumentLike[]).map((offer) => [String(offer._id), offer]),
  );

  let finalPricing: { items: OrderItemSnapshot[]; total: number };
  try {
    const standaloneIndices = new Set<number>();
    const standaloneSnapshots = new Map<number, OrderItemSnapshot>();
    const now = new Date();

    parsed.items.forEach((reqItem, index) => {
      if (!reqItem.offerId) return;
      const offer = offersById.get(reqItem.offerId);
      const isStandaloneOffer = Boolean(
        offer &&
        (!Array.isArray(offer.items) || offer.items.length === 0) &&
        typeof offer.customPrice === "number" &&
        offer.customPrice > 0,
      );
      if (!isStandaloneOffer || !offer) return;

      const evaluated = priceOffer(offer, productsById, now);
      if (evaluated.status !== "active") {
        throw new OrderValidationError("Selected offer is no longer active");
      }
      if (!isValidQuantityForUnit(reqItem.quantity, "piece")) {
        throw new OrderValidationError("Offer quantity must be a positive whole number");
      }

      const regularLineTotal = roundMoney(evaluated.regularTotal * reqItem.quantity);
      const lineTotal = roundMoney(evaluated.offerTotal * reqItem.quantity);
      const discountAmount = roundMoney(Math.max(0, regularLineTotal - lineTotal));

      standaloneIndices.add(index);
      standaloneSnapshots.set(index, {
        productId: offer._id,
        name: evaluated.title,
        salesUnit: "piece",
        quantity: reqItem.quantity,
        basePrice: evaluated.offerTotal,
        unitPrice: evaluated.offerTotal,
        regularLineTotal,
        discountAmount,
        lineTotal,
        note: (reqItem.note || "").trim(),
        choices: [],
        offerId: offer._id,
        offerTitle: evaluated.title,
        offerQuantity: reqItem.quantity,
      });
    });

    const productReqItems: RequestedOrderItem[] = [];
    const productIndexMap: number[] = [];
    parsed.items.forEach((item, index) => {
      if (!standaloneIndices.has(index)) {
        productReqItems.push(item);
        productIndexMap.push(index);
      }
    });

    let pricedProductItems: OrderItemSnapshot[] = [];
    if (productReqItems.length > 0) {
      const basePriced = priceOrderItems(productReqItems, productsById);
      const withOffers = applyActiveOfferDiscounts(productReqItems, basePriced.items, offersById, productsById, now);
      pricedProductItems = withOffers.items;
    }

    const mergedItems: OrderItemSnapshot[] = new Array(parsed.items.length);
    for (const [idx, snapshot] of standaloneSnapshots.entries()) {
      mergedItems[idx] = snapshot;
    }
    productIndexMap.forEach((origIdx, pos) => {
      mergedItems[origIdx] = pricedProductItems[pos];
    });

    finalPricing = {
      items: mergedItems,
      total: roundMoney(mergedItems.reduce((sum, item) => sum + item.lineTotal, 0)),
    };
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return void response.status(error.status).json({ message: error.message });
    }
    throw error;
  }

  const { items, total: itemsTotal } = finalPricing;
  const deliverySettings = normalizeDeliverySettings(
    (tenant as Record<string, unknown>).deliverySettings as Record<string, unknown> | undefined,
  );
  const orderType = parsed.customer?.orderType === "pickup" ? "pickup" : "delivery";
  const deliveryFee =
    orderType === "delivery" && deliverySettings.feeMode === "fixed" && deliverySettings.fixedFee > 0
      ? roundMoney(deliverySettings.fixedFee)
      : 0;
  const total = roundMoney(itemsTotal + deliveryFee);
  const businessName =
    (tenant.name as { ar?: string; en?: string } | undefined)?.ar?.trim() ||
    (tenant.name as { ar?: string; en?: string } | undefined)?.en?.trim() ||
    "";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const reference = generateOrderReference();
    const whatsappUrl = buildWhatsappUrl({
      whatsappDigits,
      reference,
      locale: parsed.locale,
      items,
      total,
      customer: parsed.customer,
      businessName,
      orderNote: parsed.orderNote,
      delivery: {
        feeMode: deliverySettings.feeMode,
        deliveryFee,
        noteAr: deliverySettings.note.ar,
      },
    });

    try {
      const created = await Order.create({
        tenantId: tenant._id,
        attemptId: parsed.attemptId,
        reference,
        locale: parsed.locale,
        status: "whatsapp_opened",
        items,
        deliveryFee,
        total,
        orderNote: parsed.orderNote,
        whatsappUrl,
        ...(parsed.customer ? { customer: parsed.customer } : {}),
      });
      return void response.status(201).json(formatOrderResponse(created));
    } catch (error: any) {
      if (error?.code === 11000) {
        const replayed = await Order.findOne({
          tenantId: tenant._id,
          attemptId: parsed.attemptId,
        }).lean();
        if (replayed) {
          return void response.status(200).json(formatOrderResponse(replayed));
        }
        if (error?.keyPattern?.reference && attempt < 2) {
          continue;
        }
      }
      throw error;
    }
  }

  response.status(500).json({ message: "Could not allocate a unique order reference" });
}));
