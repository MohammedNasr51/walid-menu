import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa6";
import {
  LuChevronDown as ChevronDown,
  LuClock as Clock,
  LuMapPin as MapPin,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuStore as Store,
  LuTrash2 as Trash2,
  LuTriangleAlert as AlertTriangle,
  LuTruck as Truck,
  LuX as X,
} from "react-icons/lu";
import {
  buildOrderPayload,
  cartLinePrice,
  cartTotal,
  getCheckoutAttempt,
  isPackedOfferLine,
  maxOfferQuantity,
  readCustomerInfo,
  reconcileCart,
  removeCartLine,
  updateOfferQuantity,
  writeCustomerInfo,
  type CartLine,
  type CustomerCheckoutInfo,
} from "../cart";
import type { Language, Offer, Product, Translate } from "../types";
import { formatMoney, getTenantSlug } from "../utils";
import { getClosedCopy, type WorkingHoursStatus } from "../workingHours";
import { QuantityStepper } from "./QuantityStepper";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

type Props = {
  open: boolean; lines: CartLine[]; products: Product[]; offers?: Offer[]; language: Language; t: Translate;
  whatsapp?: string; workingHoursStatus?: WorkingHoursStatus; showProductImages?: boolean;
  onChange: (lines: CartLine[]) => void; onClose: () => void; onOpenProduct?: (product: Product) => void; onCheckoutClick?: () => void;
};

export function CartDrawer({ open, lines, products, offers = [], language, t, whatsapp, workingHoursStatus, showProductImages = true, onChange, onClose, onOpenProduct, onCheckoutClick }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customer, setCustomer] = useState<CustomerCheckoutInfo>(readCustomerInfo);
  const ar = language === "ar";
  const isClosed = Boolean(workingHoursStatus && !workingHoursStatus.isOpen);
  const closedCopy = isClosed && workingHoursStatus ? getClosedCopy(workingHoursStatus, language) : null;
  const change = (next: CartLine[]) => { onChange(next); setError(""); };
  const updateCustomer = (patch: Partial<CustomerCheckoutInfo>) => {
    setCustomer((cur) => {
      const next = { ...cur, ...patch };
      writeCustomerInfo(next);
      return next;
    });
  };
  const hasCustomerInfo = Boolean(customer.name.trim() || customer.phone.trim() || customer.address.trim() || customer.orderType === "pickup");
  const { lines: validLines, issues } = reconcileCart(lines, products, offers, language);
  const validLineIds = new Set(validLines.map((line) => line.id));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [open, onClose]);

  async function checkout() {
    if (pending || isClosed || !whatsapp || !validLines.length || issues.length) return;
    onCheckoutClick?.();
    setPending(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/public/${encodeURIComponent(getTenantSlug())}/orders`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildOrderPayload(validLines, language, getCheckoutAttempt(validLines, products, offers, customer), customer)),
      });
      const result = await response.json() as { message?: string; whatsappUrl?: string };
      if (!response.ok || !result.whatsappUrl) throw new Error(result.message || (ar ? "تعذر حفظ الطلب" : "Could not save the order"));
      window.location.assign(result.whatsappUrl);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : (ar ? "تعذر إرسال الطلب" : "Could not submit order");
      setError(message);
      toast.error(message);
    } finally { setPending(false); }
  }

  return <div className={`cart-overlay${open ? " open" : ""}`} aria-hidden={!open} inert={!open} onMouseDown={open ? onClose : undefined}>
    <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label={ar ? "سلة الطلب" : "Order cart"} onMouseDown={(event) => event.stopPropagation()}>
      <div className="cart-head"><h2><ShoppingBag /> {ar ? "سلة الطلب" : "Your cart"}</h2><button onClick={onClose} aria-label={ar ? "إغلاق" : "Close"}><X /></button></div>
      {issues.length > 0 && (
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
      )}
      {!lines.length && <p className="cart-empty">{ar ? "السلة فارغة. اختر ما يعجبك من المنيو." : "Your cart is empty. Choose something from the menu."}</p>}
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
              <div className="cart-product-image">{offerImage ? <img src={offerImage} alt="" loading="lazy" /> : <Sparkles aria-hidden="true" />}</div>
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
                      {offer.discountAmount > 0 && <del>{formatMoney(regularPrice, language)}</del>}
                      <b>{formatMoney(totalPrice, language)}</b>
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
                <label className="cart-note">{ar ? "ملاحظات التحضير" : "Preparation notes"}<textarea maxLength={500} value={line.note} onChange={(event) => change(lines.map((item) => item.id === line.id ? { ...item, note: event.target.value } : item))} /></label>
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
        const groups = [...(product.variantGroups || []), ...(product.extraGroups || [])];
        return <article key={line.id}>
          <div className="cart-line-top">
            {showProductImages && (
              <div className="cart-product-image">{product.image ? <img src={product.image} alt="" loading="lazy" /> : <Sparkles aria-hidden="true" />}</div>
            )}
            <div className="cart-line-info"><div className="cart-line-title">
              {onOpenProduct ? (
                <button
                  type="button"
                  className="cart-line-name-btn"
                  onClick={() => {
                    onClose();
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
              {line.choices.length > 0 && <small>{line.choices.flatMap((choice) => choice.choiceIndexes.map((index) => t(groups[choice.groupIndex]?.choices[index]?.name))).filter(Boolean).join("، ")}</small>}
              <b>{formatMoney(cartLinePrice(line, product, offers), language)}</b>
            </div>
          </div>
          <div className="cart-quantity-row"><span>{ar ? "الكمية" : "Quantity"}</span>
            <QuantityStepper value={line.quantity} unit={unit} language={language} onChange={(quantity) => change(lines.map((item) => item.id === line.id ? { ...item, quantity } : item))} /></div>
          <label className="cart-note">{ar ? "ملاحظات التحضير" : "Preparation notes"}<textarea maxLength={500} value={line.note} onChange={(event) => change(lines.map((item) => item.id === line.id ? { ...item, note: event.target.value } : item))} /></label>
        </article>;
      })}</div>
      <div className="cart-foot"><p><span>{ar ? "الإجمالي" : "Total"}</span><strong>{formatMoney(cartTotal(validLines, products, offers), language)}</strong></p>
        {!isClosed && validLines.length > 0 && (
          <div className={`cart-customer-box${customerOpen ? " open" : ""}`}>
            <button
              type="button"
              className="cart-customer-toggle"
              aria-expanded={customerOpen}
              onClick={() => setCustomerOpen((openState) => !openState)}
            >
              <span className="cart-customer-toggle-label">
                <MapPin aria-hidden="true" />
                <span>{ar ? "بيانات التوصيل / الاستلام (اختياري)" : "Delivery / Pickup details (optional)"}</span>
              </span>
              <span className="cart-customer-toggle-meta">
                {hasCustomerInfo && <i className="cart-customer-dot" aria-hidden="true" />}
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
                    <input
                      type="text"
                      maxLength={100}
                      value={customer.name}
                      onChange={(event) => updateCustomer({ name: event.target.value })}
                      placeholder={ar ? "الاسم" : "Your name"}
                      aria-label={ar ? "الاسم" : "Your name"}
                    />
                    <input
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      maxLength={30}
                      value={customer.phone}
                      onChange={(event) => updateCustomer({ phone: event.target.value })}
                      placeholder={ar ? "رقم الهاتف" : "Phone number"}
                      aria-label={ar ? "رقم الهاتف" : "Phone number"}
                    />
                  </div>
                  {customer.orderType === "delivery" && (
                    <input
                      type="text"
                      maxLength={300}
                      value={customer.address}
                      onChange={(event) => updateCustomer({ address: event.target.value })}
                      placeholder={ar ? "العنوان بالتفصيل" : "Delivery address"}
                      aria-label={ar ? "العنوان بالتفصيل" : "Delivery address"}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
        {!whatsapp && !isClosed && <small>{ar ? "رقم واتساب الطلبات لم يُضبط بعد." : "Ordering WhatsApp number has not been configured."}</small>}
        {error && <div role="alert" className="cart-error"><AlertTriangle aria-hidden="true" /><span>{error}</span></div>}
        <button className={`order-add${isClosed ? " order-add-closed" : ""}`} disabled={pending || isClosed || !whatsapp || !validLines.length || Boolean(issues.length)} onClick={checkout}>
          {isClosed && closedCopy ? (
            <><Clock aria-hidden="true" />{closedCopy.ctaLabel}</>
          ) : (
            <><FaWhatsapp aria-hidden="true" />{pending ? (ar ? "جارٍ حفظ الطلب..." : "Saving order...") : (ar ? "اطلب عبر واتساب" : "Order via WhatsApp")}</>
          )}
        </button>
        {!isClosed && <small>{ar ? "اكتب اسمك وعنوان التوصيل داخل محادثة واتساب." : "Provide your name and delivery address in WhatsApp chat."}</small>}
      </div>
    </aside>
  </div>;
}
