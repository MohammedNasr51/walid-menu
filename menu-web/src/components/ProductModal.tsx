import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa6";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuCirclePlus as CirclePlus,
  LuHeart as Heart,
  LuMaximize2 as Maximize2,
  LuMinus as Minus,
  LuPlus as Plus,
  LuShare2 as Share2,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Category, Language, LocalizedText, Product, Translate } from "../types";
import { getChoiceQuantity, MAX_EXTRA_QUANTITY, type CartChoice, type CartLine } from "../cart";
import { buildProductPath, formatMoney, getProductSlug, parseMenuRoute } from "../utils";
import { ProductCard } from "./ProductCard";
import { ProductSkeletonInner } from "./ProductSkeleton";
import { QuantityStepper } from "./QuantityStepper";
import { SmartImage } from "./SmartImage";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { isValidQuantity } from "../quantity";
import { lockPageScroll } from "../scrollLock";

type Props = {
  product: Product;
  loading?: boolean;
  productSlug?: string;
  showImage?: boolean;
  asPage?: boolean;
  tourPreview?: boolean;
  categoryName?: LocalizedText;
  orderingWhatsapp?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  recommendedProducts?: Product[];
  categoriesById?: Map<string, Category>;
  showSmartBadges?: boolean;
  favoriteSet?: Set<string>;
  onToggleFavoriteId?: (productId: string) => void;
  onSelectProduct?: (product: Product) => void;
  language: Language;
  t: Translate;
  onClose: () => void;
  onAdd: (line: CartLine) => void;
};

export function ProductModal({
  product,
  loading = false,
  productSlug,
  showImage = true,
  asPage = false,
  tourPreview = false,
  categoryName,
  orderingWhatsapp,
  isFavorite = false,
  onToggleFavorite,
  recommendedProducts = [],
  categoriesById,
  showSmartBadges = true,
  favoriteSet,
  onToggleFavoriteId,
  onSelectProduct,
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
  const [extraDrafts, setExtraDrafts] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  useEffect(() => {
    setImageFailed(false);
    setPhotoLoaded(false);
  }, [product._id, product.image]);
  const [isDragging, setIsDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    engaged: boolean;
    fromHandle: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    deltaY: number;
  }>({ active: false, engaged: false, fromHandle: false, pointerId: null, startX: 0, startY: 0, startTime: 0, deltaY: 0 });
  const dragTimerRef = useRef<number | null>(null);
  const requestClose = useCallback(() => {
    if (asPage) {
      onClose();
      return;
    }
    if (isDismissing || isClosing) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof window === "undefined") {
      onClose();
      return;
    }
    setIsClosing(true);
    if (dragTimerRef.current !== null) {
      window.clearTimeout(dragTimerRef.current);
    }
    dragTimerRef.current = window.setTimeout(() => {
      dragTimerRef.current = null;
      onClose();
    }, 200);
  }, [asPage, isDismissing, isClosing, onClose]);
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
  const discount = product.discount;
  const hasExplicitDiscount = Boolean(discount && discount.type !== "none" && discount.value > 0);
  const hasPriceDiscount = Boolean(product.oldPrice && product.oldPrice > product.basePrice);
  const hasDiscount = hasExplicitDiscount || hasPriceDiscount;
  const discountPercent = hasPriceDiscount && product.oldPrice
    ? Math.round(((product.oldPrice - product.basePrice) / product.oldPrice) * 100)
    : 0;
  const discountBadgeText = hasExplicitDiscount && discount
    ? discount.type === "percentage"
      ? `-${discount.value}%`
      : `-${formatMoney(discount.value, language)}`
    : discountPercent > 0
      ? `-${discountPercent}%`
      : "";
  const variantsDelta = choices
    .filter((selection) => selection.groupIndex < variantCount)
    .reduce(
      (sum, selection) =>
        sum +
        selection.choiceIndexes.reduce(
          (part, index) =>
            part +
            (groups[selection.groupIndex]?.choices[index]?.priceDelta || 0) *
              getChoiceQuantity(selection, index),
          0,
        ),
      0,
    );
  const selectedExtrasSummary = choices
    .filter((selection) => selection.groupIndex >= variantCount)
    .reduce(
      (acc, selection) => {
        for (const index of selection.choiceIndexes) {
          const choice = groups[selection.groupIndex]?.choices[index];
          if (!choice) continue;
          const qty = getChoiceQuantity(selection, index);
          acc.count += qty;
          acc.delta += (choice.priceDelta || 0) * qty;
        }
        return acc;
      },
      { count: 0, delta: 0 },
    );
  const extrasTotal = round2(selectedExtrasSummary.delta);
  const unitPrice = round2(product.basePrice + variantsDelta);
  const totalPrice = round2(unitPrice * quantity + extrasTotal);
  const text = getCopy(language);

  useEffect(() => {
    if (asPage) {
      if (!lightboxOpen) return;
      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === "Escape") setLightboxOpen(false);
      };
      const unlockScroll = lockPageScroll();
      document.addEventListener("keydown", closeOnEscape);
      return () => {
        document.removeEventListener("keydown", closeOnEscape);
        unlockScroll();
      };
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (lightboxOpen) setLightboxOpen(false);
      else requestClose();
    };
    const unlockScroll = lockPageScroll({ lockRoot: true });
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      unlockScroll();
    };
  }, [requestClose, lightboxOpen, asPage]);

  useFocusTrap(!asPage && !lightboxOpen && !tourPreview, modalRef);

  useEffect(() => {
    return () => {
      if (dragTimerRef.current !== null) {
        window.clearTimeout(dragTimerRef.current);
      }
    };
  }, []);

  const isModalAtTop = () => {
    const modal = modalRef.current;
    if (!modal) return true;
    if (modal.scrollTop > 1) return false;
    const body = modal.querySelector<HTMLElement>(".modal-body");
    if (body && body.scrollTop > 1) return false;
    return true;
  };

  const engageDragVisuals = () => {
    setIsDragging(true);
    setHasDragged(true);
    if (modalRef.current) {
      modalRef.current.style.transition = "none";
      modalRef.current.style.transform = "translateY(0px)";
    }
    if (overlayRef.current) {
      overlayRef.current.style.transition = "none";
    }
  };

  const applyDragDelta = (deltaY: number) => {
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

  const handleDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (asPage || isDismissing || isClosing) return;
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
      engaged: true,
      fromHandle: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      deltaY: 0,
    };
    engageDragVisuals();
  };

  const handleDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || !drag.engaged || drag.pointerId !== event.pointerId) return;
    const deltaY = Math.max(0, event.clientY - drag.startY);
    drag.deltaY = deltaY;
    applyDragDelta(deltaY);
  };

  const handleBodyPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (asPage || isDismissing || isClosing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, option, .modal-drag-handle")) return;
    if (!isModalAtTop()) return;
    if (dragTimerRef.current !== null) {
      window.clearTimeout(dragTimerRef.current);
      dragTimerRef.current = null;
    }
    dragStateRef.current = {
      active: true,
      engaged: false,
      fromHandle: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      deltaY: 0,
    };
  };

  const handleBodyPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.fromHandle || drag.pointerId !== event.pointerId) return;
    const rawY = event.clientY - drag.startY;
    const rawX = event.clientX - drag.startX;
    if (!drag.engaged) {
      if (rawY < -6 || Math.abs(rawX) > 12) {
        drag.active = false;
        drag.pointerId = null;
        return;
      }
      if (rawY < 8) return;
      if (!isModalAtTop()) {
        drag.active = false;
        drag.pointerId = null;
        return;
      }
      drag.engaged = true;
      drag.startY = event.clientY;
      drag.startTime = performance.now();
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        /* Ignore pointer capture errors. */
      }
      engageDragVisuals();
      return;
    }
    const deltaY = Math.max(0, event.clientY - drag.startY);
    drag.deltaY = deltaY;
    applyDragDelta(deltaY);
  };

  const handleBodyPointerEnd = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.fromHandle || drag.pointerId !== event.pointerId) return;
    if (!drag.engaged) {
      drag.active = false;
      drag.pointerId = null;
      return;
    }
    finishDrag(event, cancelled);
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
    drag.engaged = false;
    drag.fromHandle = false;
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
        if (type === "single") {
          return { groupIndex: selection.groupIndex, choiceIndexes: [choiceIndex] };
        }
        const removing = selected.includes(choiceIndex);
        const nextIndexes = removing
          ? selected.filter((item) => item !== choiceIndex)
          : [...selected, choiceIndex];
        const nextQuantities = { ...(selection.choiceQuantities ?? {}) };
        if (removing) delete nextQuantities[String(choiceIndex)];
        const hasQuantities = Object.keys(nextQuantities).length > 0;
        return {
          groupIndex: selection.groupIndex,
          choiceIndexes: nextIndexes,
          ...(hasQuantities ? { choiceQuantities: nextQuantities } : {}),
        };
      }),
    );
  };

  const setExtraChoiceQuantity = (groupIndex: number, choiceIndex: number, nextQuantity: number) => {
    const clamped = Number.isFinite(nextQuantity)
      ? Math.max(0, Math.min(MAX_EXTRA_QUANTITY, Math.floor(nextQuantity)))
      : 0;
    setChoices((current) =>
      current.map((selection, index) => {
        if (index !== groupIndex) return selection;
        const key = String(choiceIndex);
        const nextQuantities = { ...(selection.choiceQuantities ?? {}) };
        if (clamped <= 0) {
          delete nextQuantities[key];
          const hasQuantities = Object.keys(nextQuantities).length > 0;
          return {
            groupIndex: selection.groupIndex,
            choiceIndexes: selection.choiceIndexes.filter((item) => item !== choiceIndex),
            ...(hasQuantities ? { choiceQuantities: nextQuantities } : {}),
          };
        }
        const nextIndexes = selection.choiceIndexes.includes(choiceIndex)
          ? selection.choiceIndexes
          : [...selection.choiceIndexes, choiceIndex];
        if (clamped > 1) nextQuantities[key] = clamped;
        else delete nextQuantities[key];
        const hasQuantities = Object.keys(nextQuantities).length > 0;
        return {
          groupIndex: selection.groupIndex,
          choiceIndexes: nextIndexes,
          ...(hasQuantities ? { choiceQuantities: nextQuantities } : {}),
        };
      }),
    );
  };

  const extrasTitle =
    extraGroups.length === 1 && (extraGroups[0].name.ar || extraGroups[0].name.en)
      ? t(extraGroups[0].name)
      : ar ? "الإضافات" : "Extras";
  const BackArrow = ar ? ArrowRight : ArrowLeft;
  const whatsappDigits = (orderingWhatsapp || "").replace(/\D/g, "");
  const buildProductInquiryUrl = () => {
    if (!whatsappDigits) return "";
    const arName = product.name.ar?.trim() || product.name.en?.trim() || productTitle;
    const selectedSummary = choices
      .flatMap((selection) =>
        selection.choiceIndexes.map((idx) => {
          const ch = groups[selection.groupIndex]?.choices[idx];
          const label = ch?.name.ar?.trim() || ch?.name.en?.trim() || "";
          if (!label) return "";
          const qty = getChoiceQuantity(selection, idx);
          return qty > 1 ? `${label} × ${qty}` : label;
        }),
      )
      .filter(Boolean)
      .join("، ");
    const link =
      typeof window !== "undefined"
        ? `${window.location.origin}${buildProductPath(productSlug || getProductSlug(product), parseMenuRoute(window.location.pathname, window.location.search).tenantPrefix)}`
        : "";
    const parts = [
      `مرحبًا، أود الاستفسار عن صنف: *${arName}*`,
      selectedSummary ? `الاختيارات المحددة: ${selectedSummary}` : "",
      link ? `الرابط: ${link}` : "",
    ].filter(Boolean);
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(parts.join("\n"))}`;
  };
  const productInquiryUrl = buildProductInquiryUrl();

  const hasPhoto = Boolean(product.image && !imageFailed);
  const lightboxNode = showImage && lightboxOpen && hasPhoto && product.image ? (() => {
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
          <X aria-hidden="true" />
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
            data-tour="product-share"
            onClick={shareProduct}
            aria-label={ar ? "مشاركة رابط المنتج" : "Share product link"}
            title={sharedCopied ? (ar ? "تم نسخ الرابط" : "Link copied") : (ar ? "مشاركة" : "Share")}
          >
            {sharedCopied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
          </button>
          <button type="button" className="close-button" onClick={requestClose} aria-label={text.close}><X aria-hidden="true" /></button>
        </div>
      )}
      {showImage && (
        <div className={`modal-art${hasPhoto ? " has-photo" : ""}`}>
          {hasPhoto && product.image ? (
            <>
              {!photoLoaded && <span className="skeleton modal-art-skeleton" aria-hidden="true" />}
              <SmartImage
                src={product.image}
                alt={productTitle}
                width={640}
                height={480}
                decoding="async"
                fetchPriority="high"
                className={photoLoaded ? "is-loaded" : "is-loading"}
                onLoaded={() => setPhotoLoaded(true)}
                onClick={() => setLightboxOpen(true)}
                onError={() => setImageFailed(true)}
                fallback={<Sparkles aria-hidden="true" />}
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
          {hasDiscount && discountBadgeText && (
            <span className="modal-discount-badge">{discountBadgeText}</span>
          )}
          {!product.available && <span className="modal-unavailable">{text.unavailable}</span>}
        </div>
      )}
      <div className="modal-body">
        {!showImage && ((hasDiscount && Boolean(discountBadgeText)) || !product.available) && (
          <div className="modal-inline-badges">
            {hasDiscount && discountBadgeText && (
              <span className="inline-discount-badge">{discountBadgeText}</span>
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
            <del>{formatMoney(round2(product.oldPrice + variantsDelta), language)}</del>
          )}
          {(variantsDelta > 0 || extrasTotal > 0) && (
            <span className="modal-unit-price-note">
              {variantsDelta > 0 && extrasTotal > 0
                ? (ar
                  ? `السعر ${formatMoney(unitPrice, language)} + إضافات ${formatMoney(extrasTotal, language)}`
                  : `Unit ${formatMoney(unitPrice, language)} + extras ${formatMoney(extrasTotal, language)}`)
                : variantsDelta > 0
                  ? (ar
                    ? `السعر الأساسي ${formatMoney(product.basePrice, language)} + الحجم ${formatMoney(variantsDelta, language)}`
                    : `Base ${formatMoney(product.basePrice, language)} + size ${formatMoney(variantsDelta, language)}`)
                  : (ar
                    ? `إضافات مستقلة: +${formatMoney(extrasTotal, language)}`
                    : `Independent extras: +${formatMoney(extrasTotal, language)}`)}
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
                        {group.choices.map((choice, choiceIndex) => {
                          const selection = choices[groupIndex];
                          const isSelected = selection?.choiceIndexes.includes(choiceIndex) || false;
                          if (group.type === "single") {
                            return (
                              <label className="product-choice extra-choice" key={choiceIndex}>
                                <input
                                  type="radio"
                                  name={`group-${groupIndex}`}
                                  checked={isSelected}
                                  onChange={() => toggleChoice(groupIndex, choiceIndex, "single")}
                                />
                                <span className="choice-check"><Check aria-hidden="true" /></span>
                                <span className="extra-choice-name">{t(choice.name)}</span>
                                {choice.priceDelta !== 0 && (
                                  <small className="extra-choice-price">+ {formatMoney(choice.priceDelta, language)}</small>
                                )}
                              </label>
                            );
                          }

                          const selectedQty = isSelected && selection ? getChoiceQuantity(selection, choiceIndex) : 0;
                          const draftKey = `${groupIndex}:${choiceIndex}`;
                          const inputValue = draftKey in extraDrafts ? extraDrafts[draftKey] : String(selectedQty);
                          const extraLabel = t(choice.name);
                          const extraLineDelta = round2((choice.priceDelta || 0) * selectedQty);

                          return (
                            <div
                              className={`extra-choice-row${selectedQty > 0 ? " is-selected" : ""}`}
                              key={choiceIndex}
                            >
                              <button
                                type="button"
                                className="extra-choice-main"
                                aria-pressed={selectedQty > 0}
                                onClick={() => {
                                  setExtraDrafts((prev) => {
                                    if (!(draftKey in prev)) return prev;
                                    const copy = { ...prev };
                                    delete copy[draftKey];
                                    return copy;
                                  });
                                  setExtraChoiceQuantity(groupIndex, choiceIndex, selectedQty > 0 ? 0 : 1);
                                }}
                              >
                                <span className="choice-check"><Check aria-hidden="true" /></span>
                                <span className="extra-choice-info">
                                  <span className="extra-choice-name">{extraLabel}</span>
                                  {choice.priceDelta !== 0 && (
                                    <small className="extra-choice-price">
                                      + {formatMoney(choice.priceDelta, language)}
                                      {selectedQty > 1 ? ` · ${formatMoney(extraLineDelta, language)}` : ""}
                                    </small>
                                  )}
                                </span>
                              </button>

                              {selectedQty > 0 ? (
                                <div
                                  className="extra-qty-stepper"
                                  role="group"
                                  aria-label={ar ? `كمية ${extraLabel}` : `Quantity for ${extraLabel}`}
                                >
                                  <button
                                    type="button"
                                    aria-label={ar ? `تقليل كمية ${extraLabel}` : `Decrease ${extraLabel} quantity`}
                                    onClick={() => {
                                      setExtraDrafts((prev) => {
                                        if (!(draftKey in prev)) return prev;
                                        const copy = { ...prev };
                                        delete copy[draftKey];
                                        return copy;
                                      });
                                      setExtraChoiceQuantity(groupIndex, choiceIndex, selectedQty - 1);
                                    }}
                                  >
                                    <Minus aria-hidden="true" />
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    aria-label={ar ? `عدد ${extraLabel}` : `${extraLabel} count`}
                                    value={inputValue}
                                    onFocus={(event) => event.currentTarget.select()}
                                    onChange={(event) => {
                                      const normalized = event.target.value
                                        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
                                        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
                                        .replace(/\D/g, "")
                                        .slice(0, 2);
                                      setExtraDrafts((prev) => ({ ...prev, [draftKey]: normalized }));
                                      if (!normalized) return;
                                      const parsed = Number(normalized);
                                      if (parsed >= 1) {
                                        setExtraChoiceQuantity(groupIndex, choiceIndex, parsed);
                                      }
                                    }}
                                    onBlur={() => {
                                      const draft = extraDrafts[draftKey];
                                      setExtraDrafts((prev) => {
                                        if (!(draftKey in prev)) return prev;
                                        const copy = { ...prev };
                                        delete copy[draftKey];
                                        return copy;
                                      });
                                      if (draft === undefined) return;
                                      const parsed = Number(draft);
                                      if (!draft || !Number.isFinite(parsed) || parsed <= 0) {
                                        setExtraChoiceQuantity(groupIndex, choiceIndex, 0);
                                      } else {
                                        setExtraChoiceQuantity(groupIndex, choiceIndex, parsed);
                                      }
                                    }}
                                  />
                                  <button
                                    type="button"
                                    disabled={selectedQty >= MAX_EXTRA_QUANTITY}
                                    aria-label={ar ? `زيادة كمية ${extraLabel}` : `Increase ${extraLabel} quantity`}
                                    onClick={() => {
                                      setExtraDrafts((prev) => {
                                        if (!(draftKey in prev)) return prev;
                                        const copy = { ...prev };
                                        delete copy[draftKey];
                                        return copy;
                                      });
                                      setExtraChoiceQuantity(groupIndex, choiceIndex, selectedQty + 1);
                                    }}
                                  >
                                    <Plus aria-hidden="true" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="extra-qty-add"
                                  aria-label={ar ? `إضافة ${extraLabel}` : `Add ${extraLabel}`}
                                  onClick={() => setExtraChoiceQuantity(groupIndex, choiceIndex, 1)}
                                >
                                  <Plus aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })}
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
            {unit === "kg" && (
              <small className="order-field-hint">
                {ar ? "اضغط على الرقم للكتابة" : "Tap the number to type"}
              </small>
            )}
            <QuantityStepper value={quantity} unit={unit} language={language} onChange={setQuantity} />
          </div>
          <label className="order-field">
            {ar ? "ملاحظات التحضير" : "Preparation notes"}
            <textarea
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={ar ? "اكتب ملاحظاتك الخاصة بالتحضير…" : "Write your preparation notes…"}
            />
          </label>
        </div>
        {productInquiryUrl && (
          <div className="product-inquiry-card">
            <div className="product-inquiry-copy">
              <strong>{ar ? "استفسار أو تجهيز خاص لهذا الصنف؟" : "Need a custom request or have a question?"}</strong>
              <small>{ar ? "للمناسبات الخاصة أو الطلبات المخصصة تواصل معنا مباشرة" : "Reach us directly for special occasions or custom sizing"}</small>
            </div>
            <a
              className="product-inquiry-link"
              href={productInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FaWhatsapp aria-hidden="true" />
              <span>{ar ? "اسألنا" : "Ask us"}</span>
            </a>
          </div>
        )}
        {!asPage && recommendedProducts.length > 0 && onSelectProduct && (
          <section className="modal-related-section" aria-labelledby="modal-related-title">
            <div className="modal-related-head">
              <h3 id="modal-related-title">{ar ? "قد يعجبك أيضًا" : "You may also like"}</h3>
            </div>
            <div className="modal-related-rail">
              {recommendedProducts.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  className="modal-related-card"
                  onClick={() => onSelectProduct(item)}
                >
                  {showImage && (
                    <span className="modal-related-thumb" aria-hidden="true">
                      <SmartImage
                        src={item.image}
                        alt=""
                        width={112}
                        height={84}
                        loading="lazy"
                        decoding="async"
                        fallback={<Sparkles aria-hidden="true" />}
                      />
                    </span>
                  )}
                  <span className="modal-related-info">
                    <strong>{t(item.name)}</strong>
                    <small>{formatMoney(item.basePrice, language)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        <div className="product-action-bar">
          <div className="modal-total">
            <span>{ar ? "الإجمالي" : "Total"}</span>
            <strong>{formatMoney(totalPrice, language)}</strong>
            <small className="modal-total-breakdown">
              {formatMoney(unitPrice, language)} / {unitLabel}
              {quantity !== 1 ? ` × ${quantity}` : ""}
              {extrasTotal > 0
                ? (ar ? ` + إضافات ${formatMoney(extrasTotal, language)}` : ` + extras ${formatMoney(extrasTotal, language)}`)
                : ""}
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
              data-tour="product-share"
              onClick={shareProduct}
              aria-label={ar ? "مشاركة رابط المنتج" : "Share product link"}
              title={sharedCopied ? (ar ? "تم نسخ الرابط" : "Link copied") : (ar ? "مشاركة" : "Share")}
            >
              {sharedCopied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
            </button>
          </div>
        </div>
        <article className={`product-page-card${!showImage ? " modal-no-image" : ""}`}>
          {loading ? (
            <ProductSkeletonInner asPage language={language} showImage={showImage} onClose={onClose} />
          ) : (
            productCardInner
          )}
        </article>
        {recommendedProducts.length > 0 && onSelectProduct && (
          <section className="related-products" aria-labelledby="related-products-title">
            <div className="related-products-head">
              <span>{ar ? "اختيارات قريبة من ذوقك" : "Picked to match your taste"}</span>
              <h2 id="related-products-title">{ar ? "منتجات قد تعجبك" : "Products you may like"}</h2>
            </div>
            <div className="product-grid related-products-grid">
              {recommendedProducts.map((item, idx) => (
                <ProductCard
                  key={item._id}
                  product={item}
                  index={idx}
                  language={language}
                  t={t}
                  categoryName={categoriesById?.get(item.categoryId)?.name}
                  showImage={showImage}
                  showSmartBadges={showSmartBadges}
                  isFavorite={favoriteSet?.has(item._id) ?? false}
                  onToggleFavorite={onToggleFavoriteId}
                  onOpen={onSelectProduct}
                />
              ))}
            </div>
          </section>
        )}
        {lightboxNode}
      </section>
    );
  }

  const modalOverlay = (
    <div
      ref={overlayRef}
      dir={ar ? "rtl" : "ltr"}
      className={`overlay${tourPreview ? " is-tour-preview" : ""}${isDragging ? " is-dragging" : ""}${hasDragged ? " has-dragged" : ""}${isDismissing ? " is-dismissing" : ""}${isClosing ? " is-closing" : ""}`}
      onClick={tourPreview ? undefined : requestClose}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className={`modal${tourPreview ? " is-tour-preview" : ""}${!showImage ? " modal-no-image" : ""}${isDragging ? " is-dragging" : ""}${hasDragged ? " has-dragged" : ""}${isDismissing ? " is-dismissing" : ""}${isClosing ? " is-closing" : ""}`}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={handleBodyPointerDown}
        onPointerMove={handleBodyPointerMove}
        onPointerUp={(event) => handleBodyPointerEnd(event, false)}
        onPointerCancel={(event) => handleBodyPointerEnd(event, true)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={loading ? undefined : "product-title"}
        aria-busy={loading || undefined}
      >
        {loading ? (
          <ProductSkeletonInner asPage={false} language={language} showImage={showImage} onClose={requestClose} />
        ) : (
          productCardInner
        )}
      </div>
      {lightboxNode}
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalOverlay, document.body) : modalOverlay;
}
