import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuCirclePlus as CirclePlus,
  LuHeart as Heart,
  LuMaximize2 as Maximize2,
  LuShare2 as Share2,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, LocalizedText, Product, Translate } from "../types";
import type { CartChoice, CartLine } from "../cart";
import { buildProductPath, formatMoney, getProductSlug, parseMenuRoute } from "../utils";
import { QuantityStepper } from "./QuantityStepper";
import { isValidQuantity } from "../quantity";

type Props = {
  product: Product;
  productSlug?: string;
  showImage?: boolean;
  asPage?: boolean;
  categoryName?: LocalizedText;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  language: Language;
  t: Translate;
  onClose: () => void;
  onAdd: (line: CartLine) => void;
};

export function ProductModal({
  product,
  productSlug,
  showImage = true,
  asPage = false,
  categoryName,
  isFavorite = false,
  onToggleFavorite,
  language,
  t,
  onClose,
  onAdd,
}: Props) {
  const variantGroups = product.variantGroups || [];
  const extraGroups = product.extraGroups || [];
  const groups = [...variantGroups, ...extraGroups];
  const variantCount = variantGroups.length;
  const [choices, setChoices] = useState<CartChoice[]>(
    groups.map((group, groupIndex) => ({ groupIndex, choiceIndexes: group.required && group.choices.length ? [0] : [] })),
  );
  const [extrasOpen, setExtrasOpen] = useState(() => extraGroups.some((group) => group.required));
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    deltaY: number;
  }>({ active: false, pointerId: null, startY: 0, startTime: 0, deltaY: 0 });
  const dragTimerRef = useRef<number | null>(null);
  const ar = language === "ar";
  const unit = product.salesUnit || "piece";
  const unitLabel = unit === "kg" ? (ar ? "كجم" : "kg") : (ar ? "قطعة" : "piece");
  const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  const productTitle = t(product.name);
  const shareProduct = async () => {
    try {
      const tenantPrefix = parseMenuRoute(window.location.pathname, window.location.search).tenantPrefix;
      const slugValue = productSlug || getProductSlug(product);
      const shareUrl = `${window.location.origin}${buildProductPath(slugValue, tenantPrefix)}`;
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: productTitle, url: shareUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setSharedCopied(true);
        toast.success(ar ? "تم نسخ رابط المنتج" : "Product link copied");
        window.setTimeout(() => setSharedCopied(false), 2200);
      }
    } catch {
      /* User cancelled share sheet. */
    }
  };
  const hasDiscount = Boolean(product.oldPrice && product.oldPrice > product.basePrice);
  const discountPercent = hasDiscount && product.oldPrice
    ? Math.round(((product.oldPrice - product.basePrice) / product.oldPrice) * 100)
    : 0;
  const priceDelta = choices.reduce(
    (sum, selection) =>
      sum + selection.choiceIndexes.reduce((part, index) => part + (groups[selection.groupIndex]?.choices[index]?.priceDelta || 0), 0),
    0,
  );
  const selectedExtrasSummary = choices
    .filter((selection) => selection.groupIndex >= variantCount)
    .reduce(
      (acc, selection) => {
        for (const index of selection.choiceIndexes) {
          const choice = groups[selection.groupIndex]?.choices[index];
          if (!choice) continue;
          acc.count += 1;
          acc.delta += choice.priceDelta || 0;
        }
        return acc;
      },
      { count: 0, delta: 0 },
    );
  const unitPrice = round2(product.basePrice + priceDelta);
  const totalPrice = round2(unitPrice * quantity);
  const text = getCopy(language);

  useEffect(() => {
    if (asPage) {
      if (!lightboxOpen) return;
      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === "Escape") setLightboxOpen(false);
      };
      const previousBodyOverflow = document.body.style.overflow;
      document.addEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "hidden";
      return () => {
        document.removeEventListener("keydown", closeOnEscape);
        document.body.style.overflow = previousBodyOverflow;
      };
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (lightboxOpen) setLightboxOpen(false);
      else onClose();
    };
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [onClose, lightboxOpen, asPage]);

  useEffect(() => {
    return () => {
      if (dragTimerRef.current !== null) {
        window.clearTimeout(dragTimerRef.current);
      }
    };
  }, []);

  const handleDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (asPage || isDismissing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    if (dragTimerRef.current !== null) {
      window.clearTimeout(dragTimerRef.current);
      dragTimerRef.current = null;
    }
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* Ignore pointer capture errors on synthetic events. */
    }
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      deltaY: 0,
    };
    setIsDragging(true);
    if (modalRef.current) {
      modalRef.current.style.transition = "none";
      modalRef.current.style.transform = "translateY(0px)";
    }
    if (overlayRef.current) {
      overlayRef.current.style.transition = "none";
    }
  };

  const handleDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    const deltaY = Math.max(0, event.clientY - drag.startY);
    drag.deltaY = deltaY;
    const modal = modalRef.current;
    if (modal) {
      modal.style.transform = `translateY(${deltaY}px)`;
    }
    const overlay = overlayRef.current;
    if (overlay) {
      const modalHeight = modal?.offsetHeight || 400;
      const progress = Math.min(1, deltaY / modalHeight);
      overlay.style.opacity = String(Math.max(0.2, 1 - progress * 0.75));
    }
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* Ignore release errors. */
    }
    drag.active = false;
    drag.pointerId = null;

    const modal = modalRef.current;
    const overlay = overlayRef.current;
    const modalHeight = modal?.offsetHeight || 400;
    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = drag.deltaY / elapsed;
    const closeThreshold = Math.min(120, modalHeight * 0.25);
    const shouldClose =
      !cancelled &&
      (drag.deltaY >= closeThreshold || (drag.deltaY >= 45 && velocity >= 0.45));

    setIsDragging(false);

    if (shouldClose) {
      setIsDismissing(true);
      if (modal) {
        modal.style.transition = "transform 220ms cubic-bezier(0.32, 0.72, 0, 1)";
        modal.style.transform = "translateY(100%)";
      }
      if (overlay) {
        overlay.style.transition = "opacity 200ms ease";
        overlay.style.opacity = "0";
      }
      dragTimerRef.current = window.setTimeout(() => {
        dragTimerRef.current = null;
        onClose();
      }, 210);
      return;
    }

    if (modal) {
      modal.style.transition = "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)";
      modal.style.transform = "translateY(0px)";
    }
    if (overlay) {
      overlay.style.transition = "opacity 240ms ease";
      overlay.style.opacity = "";
    }
    dragTimerRef.current = window.setTimeout(() => {
      dragTimerRef.current = null;
      if (modalRef.current) {
        modalRef.current.style.transition = "";
        modalRef.current.style.transform = "";
      }
      if (overlayRef.current) {
        overlayRef.current.style.transition = "";
      }
    }, 250);
  };

  const toggleChoice = (groupIndex: number, choiceIndex: number, type: "single" | "multi") => {
    setChoices((current) =>
      current.map((selection, index) => {
        if (index !== groupIndex) return selection;
        const selected = selection.choiceIndexes;
        return {
          ...selection,
          choiceIndexes:
            type === "single"
              ? [choiceIndex]
              : selected.includes(choiceIndex)
                ? selected.filter((item) => item !== choiceIndex)
                : [...selected, choiceIndex],
        };
      }),
    );
  };

  const extrasTitle =
    extraGroups.length === 1 && (extraGroups[0].name.ar || extraGroups[0].name.en)
      ? t(extraGroups[0].name)
      : ar ? "الإضافات" : "Extras";
  const BackArrow = ar ? ArrowRight : ArrowLeft;

  const lightboxNode = showImage && lightboxOpen && product.image ? (() => {
    const lightbox = (
      <div
        className="photo-lightbox"
        dir={ar ? "rtl" : "ltr"}
        role="dialog"
        aria-modal="true"
        aria-label={productTitle}
        onClick={(event) => { event.stopPropagation(); setLightboxOpen(false); }}
      >
        <button
          type="button"
          className="photo-lightbox-close"
          onClick={(event) => { event.stopPropagation(); setLightboxOpen(false); }}
          aria-label={text.close}
        >
          <X />
        </button>
        <figure className="photo-lightbox-frame" onClick={(event) => event.stopPropagation()}>
          <img src={product.image} alt={productTitle} />
          <figcaption>{productTitle}</figcaption>
        </figure>
      </div>
    );
    return typeof document !== "undefined" ? createPortal(lightbox, document.body) : lightbox;
  })() : null;

  const productCardInner = (
    <>
      {!asPage && (
        <div
          className={`modal-drag-handle${isDragging ? " is-dragging" : ""}`}
          aria-label={ar ? "اسحب لأسفل لإغلاق النافذة" : "Drag down to close"}
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={(event) => finishDrag(event, false)}
          onPointerCancel={(event) => finishDrag(event, true)}
        >
          <span className="modal-drag-pill" aria-hidden="true" />
        </div>
      )}
      {!asPage && (
        <div className="modal-top-actions">
          <button
            type="button"
            className="share-button"
            onClick={shareProduct}
            aria-label={ar ? "مشاركة رابط المنتج" : "Share product link"}
            title={sharedCopied ? (ar ? "تم نسخ الرابط" : "Link copied") : (ar ? "مشاركة" : "Share")}
          >
            {sharedCopied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
          </button>
          <button className="close-button" onClick={onClose} aria-label={text.close}><X /></button>
        </div>
      )}
      {showImage && (
        <div className={`modal-art${product.image ? " has-photo" : ""}`}>
          {product.image ? (
            <>
              <img
                src={product.image}
                alt={productTitle}
                decoding="async"
                fetchPriority="high"
                onClick={() => setLightboxOpen(true)}
              />
              <button
                type="button"
                className="modal-zoom-btn"
                onClick={() => setLightboxOpen(true)}
                aria-label={ar ? "تكبير صورة المنتج" : "View full product photo"}
              >
                <Maximize2 aria-hidden="true" />
                <span>{ar ? "عرض كاملة" : "Full photo"}</span>
              </button>
            </>
          ) : (
            <Sparkles aria-hidden="true" />
          )}
          {hasDiscount && discountPercent > 0 && (
            <span className="modal-discount-badge">-{discountPercent}%</span>
          )}
          {!product.available && <span className="modal-unavailable">{text.unavailable}</span>}
        </div>
      )}
      <div className="modal-body">
        {!showImage && ((hasDiscount && discountPercent > 0) || !product.available) && (
          <div className="modal-inline-badges">
            {hasDiscount && discountPercent > 0 && (
              <span className="inline-discount-badge">-{discountPercent}%</span>
            )}
            {!product.available && <span className="inline-unavailable-badge">{text.unavailable}</span>}
          </div>
        )}
        <span className="modal-kicker">
          {categoryName ? `${t(categoryName)} · ` : `${text.details} · `}
          {unit === "kg" ? (ar ? "بالكيلو" : "Per kilogram") : (ar ? "بالقطعة" : "Per piece")}
        </span>
        {asPage ? <h1 id="product-title">{t(product.name)}</h1> : <h2 id="product-title">{t(product.name)}</h2>}
        <div className="modal-unit-price">
          <span className="modal-unit-price-current">
            <strong>{formatMoney(unitPrice, language)}</strong>
            <small>/ {unitLabel}</small>
          </span>
          {hasDiscount && product.oldPrice && (
            <del>{formatMoney(round2(product.oldPrice + priceDelta), language)}</del>
          )}
          {priceDelta > 0 && (
            <span className="modal-unit-price-note">
              {ar
                ? `السعر الأساسي ${formatMoney(product.basePrice, language)} + إضافات ${formatMoney(priceDelta, language)}`
                : `Base ${formatMoney(product.basePrice, language)} + options ${formatMoney(priceDelta, language)}`}
            </span>
          )}
        </div>
        {t(product.description) && <p className="product-description">{t(product.description)}</p>}

        {variantGroups.map((group, groupIndex) => (
          <fieldset className="product-options" key={`variant-${groupIndex}`}>
            <legend>{t(group.name)}{group.required && <span> *</span>}</legend>
            <div className="product-choice-list">
              {group.choices.map((choice, choiceIndex) => (
                <label className="product-choice" key={choiceIndex}>
                  <input
                    type={group.type === "multi" ? "checkbox" : "radio"}
                    name={`group-${groupIndex}`}
                    checked={choices[groupIndex]?.choiceIndexes.includes(choiceIndex) || false}
                    onChange={() => toggleChoice(groupIndex, choiceIndex, group.type)}
                  />
                  <span className="choice-check"><Check aria-hidden="true" /></span>
                  <span>{t(choice.name)}</span>
                  {choice.priceDelta !== 0 && <small>+ {formatMoney(choice.priceDelta, language)}</small>}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        {extraGroups.length > 0 && (
          <div className={`product-extras-picker ${extrasOpen ? "open" : ""}`}>
            <button
              type="button"
              className="extras-toggle"
              aria-expanded={extrasOpen}
              onClick={() => setExtrasOpen((open) => !open)}
            >
              <span className="extras-toggle-title">
                <CirclePlus aria-hidden="true" />
                <strong>{extrasTitle}</strong>
              </span>
              <span className="extras-toggle-meta">
                {selectedExtrasSummary.count > 0 ? (
                  <span className="extras-count-badge">
                    {selectedExtrasSummary.count}
                    {selectedExtrasSummary.delta > 0 ? ` · +${formatMoney(selectedExtrasSummary.delta, language)}` : ""}
                  </span>
                ) : (
                  <small>{ar ? "اختياري" : "Optional"}</small>
                )}
                <ChevronDown className="extras-chevron" aria-hidden="true" />
              </span>
            </button>

            {extrasOpen && (
              <div className="extras-menu">
                {extraGroups.map((group, extraIdx) => {
                  const groupIndex = variantCount + extraIdx;
                  return (
                    <fieldset className="product-options extras-group" key={`extra-${groupIndex}`}>
                      {extraGroups.length > 1 && (
                        <legend>{t(group.name)}{group.required && <span> *</span>}</legend>
                      )}
                      <div className="extras-menu-list">
                        {group.choices.map((choice, choiceIndex) => (
                          <label className="product-choice extra-choice" key={choiceIndex}>
                            <input
                              type={group.type === "single" ? "radio" : "checkbox"}
                              name={`group-${groupIndex}`}
                              checked={choices[groupIndex]?.choiceIndexes.includes(choiceIndex) || false}
                              onChange={() => toggleChoice(groupIndex, choiceIndex, group.type)}
                            />
                            <span className="choice-check"><Check aria-hidden="true" /></span>
                            <span className="extra-choice-name">{t(choice.name)}</span>
                            {choice.priceDelta !== 0 && (
                              <small className="extra-choice-price">+ {formatMoney(choice.priceDelta, language)}</small>
                            )}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="product-order-fields">
          <div className="order-field">
            <span>{ar ? "الكمية" : "Quantity"}</span>
            <QuantityStepper value={quantity} unit={unit} language={language} onChange={setQuantity} />
          </div>
          <label className="order-field">
            {ar ? "ملاحظات التحضير" : "Preparation notes"}
            <textarea
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={ar ? "اكتب ملاحظاتك الخاصة بالتحضير..." : "Write your preparation notes..."}
            />
          </label>
        </div>
        <div className="product-action-bar">
          <div className="modal-total">
            <span>{ar ? "الإجمالي" : "Total"}</span>
            <strong>{formatMoney(totalPrice, language)}</strong>
            <small className="modal-total-breakdown">
              {formatMoney(unitPrice, language)} / {unitLabel}
              {quantity !== 1 ? ` × ${quantity}` : ""}
            </small>
          </div>
          <button
            className="order-add"
            disabled={
              !product.available ||
              !isValidQuantity(quantity, unit) ||
              groups.some((group, index) => group.required && !choices[index]?.choiceIndexes.length)
            }
            onClick={() => {
              onAdd({
                id: crypto.randomUUID(),
                productId: product._id,
                productName: { ar: product.name.ar || "", en: product.name.en || "" },
                quantity,
                choices: choices.filter((selection) => selection.choiceIndexes.length),
                note: note.trim(),
              });
              onClose();
            }}
          >
            <ShoppingBag aria-hidden="true" />
            <span>{ar ? "أضف إلى السلة" : "Add to cart"}</span>
          </button>
        </div>
      </div>
    </>
  );

  if (asPage) {
    return (
      <section className="product-page menu-page-enter" aria-labelledby="product-title">
        <div className="subpage-topbar">
          <button type="button" className="subpage-back-btn" onClick={onClose}>
            <BackArrow aria-hidden="true" />
            <span>{ar ? "العودة" : "Back"}</span>
          </button>
          <div className="subpage-topbar-actions">
            {onToggleFavorite && (
              <button
                type="button"
                className={`subpage-icon-btn${isFavorite ? " is-fav" : ""}`}
                aria-pressed={isFavorite}
                onClick={onToggleFavorite}
                aria-label={isFavorite ? (ar ? "إزالة من المفضلة" : "Remove from favorites") : (ar ? "إضافة إلى المفضلة" : "Add to favorites")}
              >
                <Heart aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="subpage-icon-btn"
              onClick={shareProduct}
              aria-label={ar ? "مشاركة رابط المنتج" : "Share product link"}
              title={sharedCopied ? (ar ? "تم نسخ الرابط" : "Link copied") : (ar ? "مشاركة" : "Share")}
            >
              {sharedCopied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
            </button>
          </div>
        </div>
        <article className={`product-page-card${!showImage ? " modal-no-image" : ""}`}>
          {productCardInner}
        </article>
        {lightboxNode}
      </section>
    );
  }

  return (
    <div
      ref={overlayRef}
      className={`overlay${isDragging ? " is-dragging" : ""}${isDismissing ? " is-dismissing" : ""}`}
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className={`modal${!showImage ? " modal-no-image" : ""}${isDragging ? " is-dragging" : ""}${isDismissing ? " is-dismissing" : ""}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-title"
      >
        {productCardInner}
      </div>
      {lightboxNode}
    </div>
  );
}
