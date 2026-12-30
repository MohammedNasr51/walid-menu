import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa6";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuChevronDown as ChevronDown,
  LuCirclePlus as CirclePlus,
  LuClock as Clock,
  LuLoaderCircle as LoaderCircle,
  LuMapPin as MapPin,
  LuMessageSquarePlus as MessageSquarePlus,
  LuMinus as Minus,
  LuPlus as Plus,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuStore as Store,
  LuTrash2 as Trash2,
  LuTriangleAlert as AlertTriangle,
  LuTruck as Truck,
  LuWifiOff as WifiOff,
  LuX as X,
} from "react-icons/lu";
import {
  buildOrderPayload,
  cartItemCount,
  cartLinePrice,
  cartTotal,
  clearCheckoutAttempt,
  getCheckoutAttempt,
  getChoiceQuantity,
  isCustomerInfoComplete,
  isPackedOfferLine,
  lineExtrasTotal,
  lineUnitPrice,
  MAX_EXTRA_QUANTITY,
  maxOfferQuantity,
  readCustomerInfo,
  reconcileCart,
  removeCartLine,
  updateCartLineExtraQuantity,
  updateOfferQuantity,
  validateCustomerInfo,
  writeCart,
  writeCustomerInfo,
  type CartLine,
  type CustomerCheckoutInfo,
  type CustomerInfoField,
} from "../cart";
import type { DeliverySettings, Language, Offer, Product, Translate } from "../types";
import { formatMoney, getTenantSlug } from "../utils";
import { getClosedCopy, type WorkingHoursStatus } from "../workingHours";
import { QuantityStepper } from "./QuantityStepper";
import { SmartImage } from "./SmartImage";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { lockPageScroll } from "../scrollLock";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

type Props = {
  open: boolean; lines: CartLine[]; products: Product[]; offers?: Offer[]; language: Language; t: Translate;
  whatsapp?: string; workingHoursStatus?: WorkingHoursStatus; deliverySettings?: DeliverySettings; showProductImages?: boolean; asPage?: boolean; isOffline?: boolean;
  onChange: (lines: CartLine[]) => void; onClose: () => void; onOpenProduct?: (product: Product) => void; onRefreshMenu?: () => void; onCheckoutClick?: () => void;
};

function localizeCheckoutError(rawMessage: string, ar: boolean): string {
  if (!ar) return rawMessage || "Could not submit order";
  const text = rawMessage.trim();
  if (!text) return "تعذر إرسال الطلب. يرجى المحاولة مرة أخرى.";
  if (/[\u0600-\u06FF]/.test(text)) return text;
  const lower = text.toLowerCase();
  if (lower.includes("unavailable") || lower.includes("not found") || lower.includes("deleted")) {
    return "أحد الأصناف في السلة لم يعد متاحًا الآن. تم تحديث السلة — يرجى إزالة الأصناف غير المتاحة ثم المحاولة مرة أخرى.";
  }
  if (lower.includes("offer")) {
    return "أحد العروض في السلة لم يعد متاحًا أو انتهى وقته. تم تحديث السلة — يرجى مراجعة الأصناف.";
  }
  if (lower.includes("working hours") || lower.includes("closed")) {
    return "عذرًا، التوصيل مغلق حاليًا خارج مواعيد العمل.";
  }
  if (lower.includes("choice") || lower.includes("option") || lower.includes("variant") || lower.includes("extra")) {
    return "تغيّرت خيارات أحد الأصناف. تم تحديث المنيو — يرجى مراجعة السلة.";
  }
  if (lower.includes("quantity") || lower.includes("kilogram") || lower.includes("piece")) {
    return "يرجى التأكد من صحة الكميات المحددة في السلة.";
  }
  if (lower.includes("too many") || lower.includes("rate")) {
    return "تم إرسال محاولات كثيرة، يرجى الانتظار قليلًا ثم المحاولة مرة أخرى.";
  }
  return "تعذر إتمام الطلب حاليًا. يرجى مراجعة السلة والمحاولة مرة أخرى.";
}

export function CartDrawer({ open, lines, products, offers = [], language, t, whatsapp, workingHoursStatus, deliverySettings, showProductImages = true, asPage = false, isOffline = false, onChange, onClose, onOpenProduct, onRefreshMenu, onCheckoutClick }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [customer, setCustomer] = useState<CustomerCheckoutInfo>(readCustomerInfo);
  const [orderNote, setOrderNote] = useState("");
  const [customerOpen, setCustomerOpen] = useState(() => !isCustomerInfoComplete(customer));
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [expandedExtras, setExpandedExtras] = useState<Record<string, boolean>>({});
  const [customerSubmitted, setCustomerSubmitted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Partial<Record<CustomerInfoField, boolean>>>({});
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const confirmDialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  useFocusTrap(!asPage && open && !confirmClearOpen, drawerRef, ".cart-fab");
  useFocusTrap(confirmClearOpen, confirmDialogRef);
  const ar = language === "ar";
  const isClosed = Boolean(workingHoursStatus && !workingHoursStatus.isOpen);
  const closedCopy = isClosed && workingHoursStatus ? getClosedCopy(workingHoursStatus, language) : null;
  const change = (next: CartLine[]) => { onChange(next); setError(""); };
  const updateCustomer = (patch: Partial<CustomerCheckoutInfo>) => {
    setError("");
    setCustomer((cur) => {
      const next = { ...cur, ...patch };
      writeCustomerInfo(next);
      return next;
    });
  };
  const markFieldTouched = (field: CustomerInfoField) => {
    setTouchedFields((cur) => (cur[field] ? cur : { ...cur, [field]: true }));
  };
  const customerValidation = validateCustomerInfo(customer, language);
  const showFieldError = (field: CustomerInfoField) =>
    Boolean((customerSubmitted || touchedFields[field]) && customerValidation.errors[field]);
  const { lines: validLines, issues } =
    open || asPage ? reconcileCart(lines, products, offers, language) : { lines, issues: [] as string[] };
  const validLineIds = new Set(validLines.map((line) => line.id));
  const totalCartItems = cartItemCount(lines, products);

  useEffect(() => {
    if (asPage || !open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (confirmClearOpen) setConfirmClearOpen(false);
      else onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); };
  }, [open, onClose, asPage, confirmClearOpen]);

  // Lock background page scroll cleanly without body { position: fixed } (which triggers Android Chrome
  // 100svh bottom-gap bugs when the URL bar is collapsed), sync overlay height to live visualViewport,
  // and block wheel/touch scroll-chaining at drawer boundaries.
  useEffect(() => {
    if (asPage || !open || typeof window === "undefined") return;
    const overlay = overlayRef.current;
    const unlockScroll = lockPageScroll({ lockRoot: true, lockOverscroll: true });

    const syncOverlayViewport = () => {
      if (!overlay) return;
      const vv = window.visualViewport;
      const active = document.activeElement;
      const isEditing =
        active instanceof HTMLElement &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
      const vvHeight = vv ? vv.height : 0;
      const height = Math.ceil(
        isEditing && vvHeight > 0 ? vvHeight : Math.max(window.innerHeight, vvHeight),
      );
      const top = Math.max(0, Math.round(vv ? vv.offsetTop : 0));
      if (height > 0) {
        overlay.style.top = `${top}px`;
        overlay.style.height = `${height}px`;
        overlay.style.bottom = "auto";
      }
    };

    syncOverlayViewport();
    const rafId = window.requestAnimationFrame(syncOverlayViewport);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", syncOverlayViewport);
    vv?.addEventListener("scroll", syncOverlayViewport);
    window.addEventListener("resize", syncOverlayViewport);
    overlay?.addEventListener("focusin", syncOverlayViewport);
    overlay?.addEventListener("focusout", syncOverlayViewport);

    const findScrollableAncestor = (target: EventTarget | null): HTMLElement | null => {
      if (!overlay) return null;
      let node = target instanceof HTMLElement ? target : null;
      while (node && node !== overlay) {
        if (
          node.classList.contains("cart-drawer-scroll") ||
          node.classList.contains("cart-foot") ||
          node.tagName === "TEXTAREA"
        ) {
          if (node.scrollHeight > node.clientHeight + 1) return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const onWheel = (event: WheelEvent) => {
      const scroller = findScrollableAncestor(event.target);
      if (!scroller) {
        event.preventDefault();
        return;
      }
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if ((event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom)) {
        event.preventDefault();
      }
    };

    let touchStartY = 0;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        touchStartY = event.touches[0].clientY;
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const scroller = findScrollableAncestor(event.target);
      if (!scroller) {
        event.preventDefault();
        return;
      }
      const currentY = event.touches[0].clientY;
      const deltaY = touchStartY - currentY;
      touchStartY = currentY;
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if ((deltaY < 0 && atTop) || (deltaY > 0 && atBottom)) {
        event.preventDefault();
      }
    };

    overlay?.addEventListener("wheel", onWheel, { passive: false });
    overlay?.addEventListener("touchstart", onTouchStart, { passive: true });
    overlay?.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      window.cancelAnimationFrame(rafId);
      vv?.removeEventListener("resize", syncOverlayViewport);
      vv?.removeEventListener("scroll", syncOverlayViewport);
      window.removeEventListener("resize", syncOverlayViewport);
      overlay?.removeEventListener("focusin", syncOverlayViewport);
      overlay?.removeEventListener("focusout", syncOverlayViewport);
      overlay?.removeEventListener("wheel", onWheel);
      overlay?.removeEventListener("touchstart", onTouchStart);
      overlay?.removeEventListener("touchmove", onTouchMove);
      if (overlay) {
        overlay.style.top = "";
        overlay.style.height = "";
        overlay.style.bottom = "";
      }
      unlockScroll();
    };
  }, [open, asPage]);

  useEffect(() => {
    if (!open || !lines.length) setConfirmClearOpen(false);
  }, [open, lines.length]);

  async function checkout() {
    if (pending || isClosed || isOffline || !whatsapp || !validLines.length || issues.length) return;
    if (!customerValidation.valid) {
      setCustomerSubmitted(true);
      setCustomerOpen(true);
      setError("");
      const firstMissing = customerValidation.missingFields[0];
      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          const target =
            firstMissing === "name"
              ? nameInputRef.current
              : firstMissing === "phone"
                ? phoneInputRef.current
                : firstMissing === "address"
                  ? addressInputRef.current
                  : null;
          target?.focus();
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      }
      return;
    }
    onCheckoutClick?.();
    setPending(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/public/${encodeURIComponent(getTenantSlug())}/orders`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildOrderPayload(validLines, language, getCheckoutAttempt(validLines, products, offers, customer, orderNote), customer, orderNote)),
      });
      const result = await response.json() as { message?: string; whatsappUrl?: string };
      if (!response.ok || !result.whatsappUrl) {
        if (response.status === 400 || response.status === 404 || response.status === 409) {
          onRefreshMenu?.();
        }
        throw new Error(localizeCheckoutError(result.message || "", ar));
      }
      writeCart([]);
      clearCheckoutAttempt();
      setOrderNote("");
      onChange([]);
      window.location.assign(result.whatsappUrl);
    } catch (reason) {
      const raw = reason instanceof Error ? reason.message : "";
      const message = localizeCheckoutError(raw, ar);
      setError(message);
      toast.error(message);
    } finally { setPending(false); }
  }

  const BackArrow = ar ? ArrowRight : ArrowLeft;

  const warningsBlock = issues.length > 0 ? (
    <div className="cart-warning" role="alert">
      <div className="cart-warning-head">
        <span className="cart-warning-icon" aria-hidden="true"><AlertTriangle /></span>
        <div className="cart-warning-copy">
          <strong>{ar ? "تحتاج السلة إلى مراجعة" : "Your cart needs attention"}</strong>
          <p>{ar ? "تغيّرت بعض الأصناف أو العروض منذ إضافتها. أزل الأصناف غير المتاحة للمتابعة." : "Some items or offers changed since you added them. Remove unavailable items to continue."}</p>
        </div>
      </div>
      <ul className="cart-warning-list">
        {issues.map((issue, index) => <li key={index}>{issue}</li>)}
      </ul>
      <button
        type="button"
        className="cart-warning-action"
        onClick={() => {
          change(validLines);
          toast.info(ar ? "تمت إزالة الأصناف غير المتاحة" : "Removed unavailable items");
        }}
      >
        <Trash2 aria-hidden="true" />
        <span>{ar ? "إزالة الأصناف غير المتاحة" : "Remove unavailable items"}</span>
      </button>
    </div>
  ) : null;

  const linesBlock = (
    <div className="cart-lines">{lines.map((line) => {
        if (isPackedOfferLine(line)) {
          const offer = offers.find((item) => item._id === line.offerId);
          const offerTitle = t(offer?.title) || t(line.offerTitle) || (ar ? "عرض خاص" : "Special offer");
          const offerBadge = t(offer?.badge) || (ar ? "عرض خاص" : "Special offer");
          const offerImage = offer?.image || "";
          const totalPrice = offer ? round2(offer.offerTotal * line.quantity) : 0;
          const regularPrice = offer ? round2(offer.regularTotal * line.quantity) : 0;
          const offerValid = validLineIds.has(line.id);
          return <article key={line.id} className={`cart-offer-card${offerValid ? "" : " cart-line-unavailable"}`}>
            <div className="cart-line-top">
              <div className="cart-product-image">
                <SmartImage src={offerImage} alt="" width={64} height={64} loading="lazy" decoding="async" fallback={<Sparkles aria-hidden="true" />} />
              </div>
              <div className="cart-line-info">
                <div className="cart-line-title">
                  <strong>{offerTitle}</strong>
                  <button
                    type="button"
                    onClick={() => change(removeCartLine(lines, line.id))}
                    aria-label={ar ? `حذف العرض ${offerTitle}` : `Remove offer ${offerTitle}`}
                  ><Trash2 aria-hidden="true" /></button>
                </div>
                <small className={`cart-offer-label${offerValid ? "" : " unavailable"}`}>
                  {offerValid ? offerBadge : (ar ? "لم يعد متاحًا" : "No longer available")}
                </small>
                <div className="cart-offer-contents">
                  {line.offerItems!.length > 0 ? (
                    line.offerItems!.map((item, idx) => {
                      const prod = products.find((p) => p._id === item.productId);
                      const offerItemMeta = offer?.items[idx];
                      const itemName = t(prod?.name) || t(offerItemMeta?.productName) || (ar ? "صنف" : "Item");
                      const itemUnit = prod?.salesUnit || offerItemMeta?.salesUnit || "piece";
                      const scaledQty = round2(item.quantity * line.quantity);
                      const unitLabel = itemUnit === "kg" ? (ar ? "كجم" : "kg") : (ar ? "قطعة" : scaledQty === 1 ? "piece" : "pieces");
                      return <small key={`${item.productId}-${idx}`}>{scaledQty} {unitLabel} {itemName}</small>;
                    })
                  ) : (
                    (t(offer?.description) || t(line.offerDescription)) && (
                      <small>{t(offer?.description) || t(line.offerDescription)}</small>
                    )
                  )}
                </div>
                <div className="cart-offer-price-row">
                  {offer ? (
                    <>
                      <span className="cart-unit-price">
                        {ar ? `سعر العرض: ${formatMoney(offer.offerTotal, language)}` : `Per offer: ${formatMoney(offer.offerTotal, language)}`}
                      </span>
                      <div className="cart-line-total-row">
                        {offer.discountAmount > 0 && <del>{formatMoney(regularPrice, language)}</del>}
                        <b>{ar ? "الإجمالي:" : "Total:"} {formatMoney(totalPrice, language)}</b>
                      </div>
                    </>
                  ) : (
                    <span className="cart-unavailable-price">{ar ? "العرض منتهي أو تم تعديله" : "Offer ended or updated"}</span>
                  )}
                </div>
              </div>
            </div>
            {offerValid && (
              <>
                <div className="cart-quantity-row">
                  <span>{ar ? "عدد العروض" : "Offer quantity"}</span>
                  <QuantityStepper
                    value={line.quantity}
                    unit="piece"
                    max={maxOfferQuantity(line.offerItems!)}
                    language={language}
                    onChange={(quantity) => change(updateOfferQuantity(lines, line.id, quantity))}
                  />
                </div>
                {line.note || expandedNotes[line.id] ? (
                  <label className="cart-note">
                    {ar ? "ملاحظة" : "Note"}
                    <textarea
                      maxLength={500}
                      value={line.note}
                      placeholder={ar ? "اكتب ملاحظة للعرض…" : "Add a note for this offer…"}
                      onChange={(event) => change(lines.map((item) => item.id === line.id ? { ...item, note: event.target.value } : item))}
                    />
                  </label>
                ) : (
                  <button
                    type="button"
                    className="cart-note-toggle"
                    onClick={() => setExpandedNotes((cur) => ({ ...cur, [line.id]: true }))}
                  >
                    <MessageSquarePlus aria-hidden="true" />
                    <span>{ar ? "إضافة ملاحظة" : "Add note"}</span>
                  </button>
                )}
              </>
            )}
          </article>;
        }

        const product = products.find((item) => item._id === line.productId);
        if (!product) {
          const fallbackName = t(line.productName) || (ar ? "صنف غير متاح" : "Unavailable item");
          return (
            <article key={line.id} className="cart-line-unavailable">
              <div className="cart-line-title">
                <strong>{fallbackName}</strong>
                <button
                  type="button"
                  onClick={() => change(removeCartLine(lines, line.id))}
                  aria-label={ar ? `حذف ${fallbackName}` : `Remove ${fallbackName}`}
                ><Trash2 aria-hidden="true" /></button>
              </div>
              <small className="cart-offer-label unavailable">{ar ? "لم يعد متاحًا في المنيو" : "No longer available on the menu"}</small>
            </article>
          );
        }
        const unit = product.salesUnit || "piece";
        const unitPrice = lineUnitPrice(line, product);
        const extrasSubtotal = lineExtrasTotal(line, product);
        const totalPrice = cartLinePrice(line, product, offers);
        const variantGroups = product.variantGroups || [];
        const extraGroups = product.extraGroups || [];
        const variantCount = variantGroups.length;
        const multiExtraGroups = extraGroups
          .map((group, idx) => ({ group, groupIndex: variantCount + idx }))
          .filter(({ group }) => group.type === "multi" && group.choices.length > 0);
        const variantLabels = line.choices
          .filter((choice) => choice.groupIndex < variantCount)
          .flatMap((choice) =>
            choice.choiceIndexes.map((index) => t(variantGroups[choice.groupIndex]?.choices[index]?.name)),
          )
          .filter(Boolean);
        const selectedExtraEntries = line.choices
          .filter((choice) => choice.groupIndex >= variantCount)
          .flatMap((choice) => {
            const extraGroup = extraGroups[choice.groupIndex - variantCount];
            if (!extraGroup) return [];
            return choice.choiceIndexes
              .map((choiceIndex) => {
                const option = extraGroup.choices[choiceIndex];
                if (!option) return null;
                const qty = getChoiceQuantity(choice, choiceIndex);
                return {
                  groupIndex: choice.groupIndex,
                  choiceIndex,
                  isMulti: extraGroup.type === "multi",
                  name: t(option.name),
                  priceDelta: option.priceDelta || 0,
                  qty,
                };
              })
              .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
          });
        const extrasEditorOpen = Boolean(expandedExtras[line.id]);

        return <article key={line.id}>
          <div className="cart-line-top">
            {showProductImages && (
              <div className="cart-product-image">
                <SmartImage src={product.image} alt="" width={64} height={64} loading="lazy" decoding="async" fallback={<Sparkles aria-hidden="true" />} />
              </div>
            )}
            <div className="cart-line-info"><div className="cart-line-title">
              {onOpenProduct ? (
                <button
                  type="button"
                  className="cart-line-name-btn"
                  onClick={() => {
                    onOpenProduct(product);
                  }}
                >
                  <strong>{t(product.name)}</strong>
                </button>
              ) : (
                <strong>{t(product.name)}</strong>
              )}
              <button
                type="button"
                onClick={() => change(removeCartLine(lines, line.id))}
                aria-label={ar ? `حذف ${t(product.name)}` : `Remove ${t(product.name)}`}
              ><Trash2 aria-hidden="true" /></button></div>
              {variantLabels.length > 0 && <small>{variantLabels.join("، ")}</small>}
              <div className="cart-line-pricing cart-line-pricing-compact">
                <span className="cart-unit-price">
                  {line.quantity !== 1
                    ? `${formatMoney(unitPrice, language)} × ${line.quantity}`
                    : formatMoney(unitPrice, language)}
                  {extrasSubtotal > 0
                    ? (ar ? ` + إضافات ${formatMoney(extrasSubtotal, language)}` : ` + extras ${formatMoney(extrasSubtotal, language)}`)
                    : ""}
                </span>
                <b className="cart-line-total">{formatMoney(totalPrice, language)}</b>
              </div>
            </div>
          </div>

          <div className="cart-quantity-row"><span>{ar ? "الكمية" : "Quantity"}</span>
            <QuantityStepper value={line.quantity} unit={unit} language={language} onChange={(quantity) => change(lines.map((item) => item.id === line.id ? { ...item, quantity } : item))} /></div>

          <div className="cart-line-inline-actions">
            {(multiExtraGroups.length > 0 || selectedExtraEntries.length > 0) && (
              <button
                type="button"
                className={`cart-note-toggle${extrasEditorOpen ? " is-active" : ""}`}
                aria-expanded={extrasEditorOpen}
                onClick={() => setExpandedExtras((cur) => ({ ...cur, [line.id]: !cur[line.id] }))}
              >
                <CirclePlus aria-hidden="true" />
                <span>
                  {extrasEditorOpen
                    ? (ar ? "إخفاء الإضافات" : "Hide extras")
                    : selectedExtraEntries.length > 0
                      ? (ar ? `الإضافات (${selectedExtraEntries.length}) · تعديل` : `Extras (${selectedExtraEntries.length}) · Edit`)
                      : (ar ? "إضافة إضافات" : "Add extras")}
                </span>
              </button>
            )}
            <button
              type="button"
              className={`cart-note-toggle${expandedNotes[line.id] ? " is-active" : ""}`}
              aria-expanded={Boolean(expandedNotes[line.id])}
              onClick={() => setExpandedNotes((cur) => ({ ...cur, [line.id]: !cur[line.id] }))}
            >
              <MessageSquarePlus aria-hidden="true" />
              <span>
                {expandedNotes[line.id]
                  ? (ar ? "إخفاء الملاحظة" : "Hide note")
                  : line.note.trim()
                    ? (ar ? "تعديل الملاحظة" : "Edit note")
                    : (ar ? "إضافة ملاحظة" : "Add note")}
              </span>
            </button>
          </div>

          {extrasEditorOpen && (
            multiExtraGroups.length > 0 ? (
              <div className="cart-extras-editor">
                {multiExtraGroups.map(({ group, groupIndex }) => {
                  const selection = line.choices.find((c) => c.groupIndex === groupIndex);
                  return (
                    <div className="cart-extras-list" key={groupIndex}>
                      {group.choices.map((option, choiceIndex) => {
                        const selected = selection?.choiceIndexes.includes(choiceIndex) || false;
                        const qty = selected && selection ? getChoiceQuantity(selection, choiceIndex) : 0;
                        const optionName = t(option.name);
                        const rowCost = round2((option.priceDelta || 0) * Math.max(1, qty));
                        return (
                          <div className={`cart-extra-row${qty > 0 ? " is-active" : ""}`} key={choiceIndex}>
                            <span className="cart-extra-label">
                              <span>{optionName}</span>
                              {option.priceDelta > 0 && (
                                <small>+{formatMoney(qty > 1 ? rowCost : option.priceDelta, language)}</small>
                              )}
                            </span>
                            {qty > 0 ? (
                              <div className="cart-extra-stepper" role="group" aria-label={ar ? `كمية ${optionName}` : `Quantity for ${optionName}`}>
                                <button
                                  type="button"
                                  aria-label={ar ? `تقليل ${optionName}` : `Decrease ${optionName}`}
                                  onClick={() =>
                                    change(updateCartLineExtraQuantity(lines, line.id, groupIndex, choiceIndex, qty - 1))
                                  }
                                >
                                  <Minus aria-hidden="true" />
                                </button>
                                <span>{qty}</span>
                                <button
                                  type="button"
                                  disabled={qty >= MAX_EXTRA_QUANTITY}
                                  aria-label={ar ? `زيادة ${optionName}` : `Increase ${optionName}`}
                                  onClick={() =>
                                    change(updateCartLineExtraQuantity(lines, line.id, groupIndex, choiceIndex, qty + 1))
                                  }
                                >
                                  <Plus aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="cart-extra-add-btn"
                                aria-label={ar ? `إضافة ${optionName}` : `Add ${optionName}`}
                                onClick={() =>
                                  change(updateCartLineExtraQuantity(lines, line.id, groupIndex, choiceIndex, 1))
                                }
                              >
                                <Plus aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ) : selectedExtraEntries.length > 0 ? (
              <div className="cart-extras-list" aria-label={ar ? "الإضافات المختارة" : "Selected extras"}>
                {selectedExtraEntries.map((entry) => {
                  const entryCost = round2(entry.priceDelta * entry.qty);
                  return (
                    <div className="cart-extra-row" key={`${entry.groupIndex}-${entry.choiceIndex}`}>
                      <span className="cart-extra-label">
                        <span>{entry.name}</span>
                        {entryCost > 0 && <small>+{formatMoney(entryCost, language)}</small>}
                      </span>
                      {entry.qty > 1 && <small>× {entry.qty}</small>}
                    </div>
                  );
                })}
              </div>
            ) : null
          )}

          {!expandedNotes[line.id] && line.note.trim() && (
            <button
              type="button"
              className="cart-note-preview"
              onClick={() => setExpandedNotes((cur) => ({ ...cur, [line.id]: true }))}
            >
              <strong>{ar ? "ملاحظة:" : "Note:"}</strong>
              <span>{line.note.trim()}</span>
            </button>
          )}

          {expandedNotes[line.id] && (
            <label className="cart-note">
              {ar ? "ملاحظة" : "Note"}
              <textarea
                maxLength={500}
                value={line.note}
                placeholder={ar ? "اكتب ملاحظة التحضير…" : "Add a preparation note…"}
                onChange={(event) => change(lines.map((item) => item.id === line.id ? { ...item, note: event.target.value } : item))}
              />
            </label>
          )}
        </article>;
      })}</div>
  );

  const itemsSubtotal = cartTotal(validLines, products, offers);
  const feeMode = deliverySettings?.feeMode ?? "by_area";
  const isDelivery = customer.orderType === "delivery";
  const appliedDeliveryFee =
    isDelivery && feeMode === "fixed" && typeof deliverySettings?.fixedFee === "number" && deliverySettings.fixedFee > 0
      ? round2(deliverySettings.fixedFee)
      : 0;
  const grandTotal = round2(itemsSubtotal + appliedDeliveryFee);
  const deliveryPolicyNote =
    (ar ? deliverySettings?.note?.ar?.trim() : deliverySettings?.note?.en?.trim()) ||
    (ar
      ? "تُحدَّد رسوم التوصيل حسب المنطقة عبر واتساب"
      : "Delivery fee is confirmed by area on WhatsApp");

  const summaryBlock = (
    <div className={asPage ? "cart-foot cart-page-summary" : "cart-foot"}>
      {validLines.length > 0 && appliedDeliveryFee > 0 && (
        <div className="cart-subtotal-breakdown">
          <div>
            <span>{ar ? "الأصناف" : "Items"}</span>
            <span>{formatMoney(itemsSubtotal, language)}</span>
          </div>
          <div>
            <span>{ar ? "التوصيل" : "Delivery"}</span>
            <span>+ {formatMoney(appliedDeliveryFee, language)}</span>
          </div>
        </div>
      )}
      <div className="cart-total-header">
        <p>
          <span>{ar ? "الإجمالي" : "Total"}</span>
          <strong>{formatMoney(grandTotal, language)}</strong>
        </p>
        {validLines.length > 0 && appliedDeliveryFee === 0 && (
          <small className={`cart-delivery-inline${!isDelivery || feeMode === "free" ? " is-free" : ""}`}>
            {!isDelivery
              ? (ar ? "استلام من الفرع · بدون رسوم توصيل" : "Branch pickup · No delivery fee")
              : feeMode === "free"
                ? (ar ? "توصيل مجاني" : "Free delivery")
                : deliveryPolicyNote}
          </small>
        )}
      </div>
        {!isClosed && validLines.length > 0 && (
          <div className={`cart-customer-box${customerOpen ? " open" : ""}${customerSubmitted && !customerValidation.valid ? " has-error" : ""}`}>
            <button
              type="button"
              className="cart-customer-toggle"
              aria-expanded={customerOpen}
              onClick={() => setCustomerOpen((openState) => !openState)}
            >
              <span className="cart-customer-toggle-label">
                <MapPin aria-hidden="true" />
                <span>{ar ? "بيانات التوصيل / الاستلام" : "Delivery / Pickup details"}</span>
              </span>
              <span className="cart-customer-toggle-meta">
                <span className={`cart-customer-status ${customerValidation.valid ? "complete" : "required"}`}>
                  {customerValidation.valid
                    ? (ar ? "مكتمل" : "Complete")
                    : (ar ? "مطلوب" : "Required")}
                </span>
                <ChevronDown className="cart-customer-chevron" aria-hidden="true" />
              </span>
            </button>
            <div
              className="cart-customer-collapse"
              aria-hidden={!customerOpen}
              inert={!customerOpen}
            >
              <div className="cart-customer-collapse-inner">
                <div className="cart-customer-fields">
                  <div className="cart-order-type" role="group" aria-label={ar ? "طريقة الاستلام" : "Order type"}>
                    <button
                      type="button"
                      className={customer.orderType === "delivery" ? "active" : ""}
                      aria-pressed={customer.orderType === "delivery"}
                      onClick={() => updateCustomer({ orderType: "delivery" })}
                    >
                      <Truck aria-hidden="true" />
                      <span>{ar ? "توصيل" : "Delivery"}</span>
                    </button>
                    <button
                      type="button"
                      className={customer.orderType === "pickup" ? "active" : ""}
                      aria-pressed={customer.orderType === "pickup"}
                      onClick={() => updateCustomer({ orderType: "pickup" })}
                    >
                      <Store aria-hidden="true" />
                      <span>{ar ? "استلام من الفرع" : "Branch pickup"}</span>
                    </button>
                  </div>
                  <div className="cart-customer-grid">
                    <div className="cart-customer-field">
                      <input
                        ref={nameInputRef}
                        type="text"
                        autoComplete="name"
                        required
                        aria-required="true"
                        aria-invalid={showFieldError("name")}
                        className={showFieldError("name") ? "is-invalid" : undefined}
                        maxLength={40}
                        value={customer.name}
                        onChange={(event) => updateCustomer({ name: event.target.value })}
                        onBlur={() => markFieldTouched("name")}
                        placeholder={ar ? "الاسم بالعربية *" : "Your name (Arabic) *"}
                        aria-label={ar ? "الاسم بالعربية" : "Your name in Arabic"}
                      />
                      {showFieldError("name") && (
                        <span className="cart-field-error" role="alert">{customerValidation.errors.name}</span>
                      )}
                    </div>
                    <div className="cart-customer-field">
                      <input
                        ref={phoneInputRef}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        dir="ltr"
                        required
                        aria-required="true"
                        aria-invalid={showFieldError("phone")}
                        className={showFieldError("phone") ? "is-invalid" : undefined}
                        maxLength={30}
                        value={customer.phone}
                        onChange={(event) => updateCustomer({ phone: event.target.value })}
                        onBlur={() => markFieldTouched("phone")}
                        placeholder={ar ? "رقم الهاتف (01xxxxxxxxx) *" : "Phone number (01xxxxxxxxx) *"}
                        aria-label={ar ? "رقم الهاتف" : "Phone number"}
                      />
                      {showFieldError("phone") && (
                        <span className="cart-field-error" role="alert">{customerValidation.errors.phone}</span>
                      )}
                    </div>
                  </div>
                  {customer.orderType === "delivery" && (
                    <div className="cart-customer-field">
                      <input
                        ref={addressInputRef}
                        type="text"
                        autoComplete="street-address"
                        required
                        aria-required="true"
                        aria-invalid={showFieldError("address")}
                        className={showFieldError("address") ? "is-invalid" : undefined}
                        maxLength={180}
                        value={customer.address}
                        onChange={(event) => updateCustomer({ address: event.target.value })}
                        onBlur={() => markFieldTouched("address")}
                        placeholder={ar ? "العنوان بالعربية بالتفصيل *" : "Delivery address (Arabic) *"}
                        aria-label={ar ? "العنوان بالعربية بالتفصيل" : "Delivery address in Arabic"}
                      />
                      {showFieldError("address") && (
                        <span className="cart-field-error" role="alert">{customerValidation.errors.address}</span>
                      )}
                    </div>
                  )}
                  <div className="cart-customer-field">
                    <input
                      type="text"
                      maxLength={500}
                      value={orderNote}
                      onChange={(event) => setOrderNote(event.target.value)}
                      placeholder={ar ? "ملاحظات عامة على الطلب (اختياري — مثال: تغليف هدية)" : "General order note (optional — e.g. gift wrap)"}
                      aria-label={ar ? "ملاحظات عامة على الطلب" : "General order note"}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {!whatsapp && !isClosed && <small>{ar ? "رقم واتساب الطلبات لم يُضبط بعد." : "Ordering WhatsApp number has not been configured."}</small>}
        {isOffline && (
          <div role="status" className="cart-offline-note">
            <WifiOff aria-hidden="true" />
            <span>{ar ? "أنت غير متصل بالإنترنت حاليًا. سلتك محفوظة — أرسل الطلب عند عودة الاتصال." : "You’re offline right now. Your cart is saved — send your order once reconnected."}</span>
          </div>
        )}
        {error && <div role="alert" className="cart-error"><AlertTriangle aria-hidden="true" /><span>{error}</span></div>}
        <button className={`order-add${isClosed ? " order-add-closed" : ""}${isOffline ? " order-add-offline" : ""}`} disabled={pending || isClosed || isOffline || !whatsapp || !validLines.length || Boolean(issues.length)} onClick={checkout}>
          {isOffline ? (
            <><WifiOff aria-hidden="true" /><span>{ar ? "يتطلب اتصالًا بالإنترنت للإرسال" : "Internet required to send"}</span></>
          ) : isClosed && closedCopy ? (
            <><Clock aria-hidden="true" />{closedCopy.ctaLabel}</>
          ) : (
            <>
              {pending ? <LoaderCircle className="btn-spinner" aria-hidden="true" /> : <FaWhatsapp aria-hidden="true" />}
              <span>{pending ? (ar ? "جارٍ حفظ الطلب…" : "Saving order…") : (ar ? "اطلب عبر واتساب" : "Order via WhatsApp")}</span>
            </>
          )}
        </button>
      </div>
  );

  const confirmClearModal = confirmClearOpen ? (
    <div
      className="cart-confirm-overlay"
      role="presentation"
      onMouseDown={(event) => {
        event.stopPropagation();
        setConfirmClearOpen(false);
      }}
    >
      <div
        ref={confirmDialogRef}
        tabIndex={-1}
        className="cart-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cart-confirm-title"
        aria-describedby="cart-confirm-desc"
        dir={ar ? "rtl" : "ltr"}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="cart-confirm-icon" aria-hidden="true">
          <Trash2 />
        </div>
        <h3 id="cart-confirm-title">{ar ? "تفريغ السلة؟" : "Clear your cart?"}</h3>
        <p id="cart-confirm-desc">
          {ar
            ? "سيتم حذف جميع الأصناف والعروض الموجودة في السلة حاليًا."
            : "All items and offers currently in your cart will be removed."}
        </p>
        <div className="cart-confirm-actions">
          <button
            type="button"
            className="cart-confirm-cancel"
            onClick={() => setConfirmClearOpen(false)}
          >
            {ar ? "إلغاء" : "Cancel"}
          </button>
          <button
            type="button"
            className="cart-confirm-danger"
            onClick={() => {
              change([]);
              setConfirmClearOpen(false);
              toast.info(ar ? "تم تفريغ السلة" : "Cart cleared");
            }}
          >
            <Trash2 aria-hidden="true" />
            <span>{ar ? "تأكيد التفريغ" : "Clear cart"}</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (asPage) {
    return (
      <section className="cart-page menu-page-enter" aria-labelledby="cart-page-title">
        <header className="cart-page-head">
          <div className="cart-page-inner">
            <button type="button" className="subpage-back-btn" onClick={onClose}>
              <BackArrow aria-hidden="true" />
              <span>{ar ? "العودة" : "Back"}</span>
            </button>
            <h1 id="cart-page-title" className="subpage-title">
              <ShoppingBag aria-hidden="true" />
              <span>{ar ? "سلة الطلب" : "Your cart"}</span>
              {totalCartItems > 0 && <b className="subpage-count">{totalCartItems}</b>}
            </h1>
            {lines.length > 0 && (
              <button
                type="button"
                className="subpage-clear-btn"
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 aria-hidden="true" />
                <span>{ar ? "تفريغ السلة" : "Clear cart"}</span>
              </button>
            )}
          </div>
        </header>

        <div className="cart-page-scroll">
          <div className="cart-page-inner cart-page-body">
            {warningsBlock}

            {!lines.length ? (
              <div className="cart-page-empty">
                <ShoppingBag aria-hidden="true" />
                <h2>{ar ? "السلة فارغة حاليًا" : "Your cart is currently empty"}</h2>
                <p>{ar ? "اختر ما يعجبك من الحلويات والمشروبات وأضفه إلى السلة." : "Browse our sweets and drinks and add your favorites to the cart."}</p>
                <button type="button" className="order-add" onClick={onClose}>
                  <BackArrow aria-hidden="true" />
                  <span>{ar ? "تصفح المنيو" : "Browse menu"}</span>
                </button>
              </div>
            ) : (
              linesBlock
            )}
          </div>
        </div>

        {lines.length > 0 && (
          <div className="cart-page-fixed-foot">
            <div className="cart-page-inner">{summaryBlock}</div>
          </div>
        )}
        {confirmClearModal}
      </section>
    );
  }

  const drawerOverlay = (
    <div
      ref={overlayRef}
      dir={ar ? "rtl" : "ltr"}
      className={`cart-overlay${open ? " open" : ""}`}
      aria-hidden={!open}
      inert={!open}
      onMouseDown={open ? onClose : undefined}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={ar ? "سلة الطلب" : "Order cart"}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="cart-head">
          <h2>
            <ShoppingBag aria-hidden="true" />
            <span>{ar ? "سلة الطلب" : "Your cart"}</span>
            {totalCartItems > 0 && <span className="cart-head-count">{totalCartItems}</span>}
          </h2>
          <div className="cart-head-actions">
            {lines.length > 0 && (
              <button
                type="button"
                className="cart-clear-btn"
                onClick={() => setConfirmClearOpen(true)}
                aria-label={ar ? "تفريغ السلة" : "Clear cart"}
              >
                <Trash2 aria-hidden="true" />
                <span>{ar ? "تفريغ" : "Clear"}</span>
              </button>
            )}
            <button type="button" className="cart-close-btn" onClick={onClose} aria-label={ar ? "إغلاق" : "Close"}><X aria-hidden="true" /></button>
          </div>
        </div>
        <div className={`cart-drawer-scroll${!lines.length && !warningsBlock ? " is-empty" : ""}`}>
          {warningsBlock}
          {!lines.length ? (
            <div className="cart-empty cart-drawer-empty">
              <span className="cart-drawer-empty-icon" aria-hidden="true"><ShoppingBag /></span>
              <h3>{ar ? "السلة فارغة حاليًا" : "Your cart is currently empty"}</h3>
              <p>{ar ? "اختر ما يعجبك من الحلويات والمشروبات وأضفه إلى السلة." : "Browse our sweets and drinks and add your favorites to the cart."}</p>
              <button type="button" className="order-add cart-drawer-browse-btn" onClick={onClose}>
                <BackArrow aria-hidden="true" />
                <span>{ar ? "تصفح المنيو" : "Browse menu"}</span>
              </button>
            </div>
          ) : (
            linesBlock
          )}
        </div>
        {summaryBlock}
      </aside>
      {confirmClearModal}
    </div>
  );

  return typeof document !== "undefined" ? createPortal(drawerOverlay, document.body) : drawerOverlay;
}
