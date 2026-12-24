import { memo, useEffect, useRef, useState } from "react";
import {
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuCoffee as Coffee,
  LuEye as Eye,
  LuFlame as Flame,
  LuHeart as Heart,
  LuMinus as Minus,
  LuPlus as Plus,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, LocalizedText, Product, SmartBadgeKey, Translate } from "../types";
import { formatMoney } from "../utils";
import { SmartImage } from "./SmartImage";

type Props = {
  product: Product;
  language: Language;
  t: Translate;
  categoryName?: LocalizedText;
  showImage?: boolean;
  showSmartBadges?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
  cartQuantity?: number;
  onQuickAdd?: (product: Product) => void;
  onQuickChangeQty?: (nextQty: number, product: Product) => void;
  index?: number;
  onOpen: (product: Product) => void;
};

const SMART_BADGE_META: Record<SmartBadgeKey, { ar: string; en: string; className: string }> = {
  most_ordered: { ar: "الأكثر طلبًا", en: "Most ordered", className: "smart-badge smart-badge-ordered" },
  most_viewed: { ar: "الأكثر مشاهدة", en: "Most viewed", className: "smart-badge smart-badge-viewed" },
  new: { ar: "جديد", en: "New", className: "smart-badge smart-badge-new" },
};

const cardObserverCallbacks = new WeakMap<Element, () => void>();
let sharedCardObserver: IntersectionObserver | null = null;

function getSharedCardObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return null;
  if (!sharedCardObserver) {
    sharedCardObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const notify = cardObserverCallbacks.get(entry.target);
          cardObserverCallbacks.delete(entry.target);
          sharedCardObserver?.unobserve(entry.target);
          notify?.();
        }
      },
      { threshold: 0.02, rootMargin: "0px 0px -8px 0px" },
    );
  }
  return sharedCardObserver;
}

function shouldAnimateOnScroll(): boolean {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return true;
}

export const ProductCard = memo(function ProductCard({
  product,
  language,
  t,
  categoryName,
  showImage = true,
  showSmartBadges = true,
  isFavorite = false,
  onToggleFavorite,
  cartQuantity = 0,
  onQuickAdd,
  onQuickChangeQty,
  index = 0,
  onOpen,
}: Props) {
  const isDrink = /drink|latte|coffee|shake|matcha/i.test(product.name.en);
  const discount = product.discount;
  const cardRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(() => !shouldAnimateOnScroll());
  const ar = language === "ar";
  const unit = product.salesUnit === "kg" ? "kg" : "piece";
  const step = unit === "kg" ? 0.5 : 1;
  const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
  const requiredGroups = [
    ...(product.variantGroups || []).filter((g) => g.required),
    ...(product.extraGroups || []).filter((g) => g.required),
  ];
  const hasRequiredOptions = requiredGroups.length > 0;
  const hasPriceVariants = requiredGroups.some((g) => g.choices.some((c) => (c.priceDelta || 0) > 0));
  const chooseLabel = (() => {
    if (requiredGroups.length === 1) {
      const groupTitle = t(requiredGroups[0].name).trim();
      if (groupTitle && groupTitle.length <= 12) {
        return ar ? `اختر ${groupTitle}` : `Choose ${groupTitle.toLowerCase()}`;
      }
    }
    return ar ? "اختر الخيارات" : "Choose options";
  })();
  const ChooseArrow = ar ? ChevronLeft : ChevronRight;
  const canQuickAdd = Boolean(product.available && !hasRequiredOptions && onQuickAdd);

  useEffect(() => {
    if (inView || !shouldAnimateOnScroll()) return;
    const node = cardRef.current;
    const observer = getSharedCardObserver();
    if (!node || !observer) return;
    cardObserverCallbacks.set(node, () => setInView(true));
    observer.observe(node);
    return () => {
      cardObserverCallbacks.delete(node);
      observer.unobserve(node);
    };
  }, [inView]);

  const hasDiscount = Boolean(discount && discount.type !== "none" && discount.value > 0);
  const hasSmartBadges = Boolean(showSmartBadges && product.smartBadges?.length);
  const hasTags = Boolean(product.tags?.length);
  const showInlineBadges = !showImage && (hasDiscount || !product.available);
  const hasMetaRow = hasSmartBadges || hasTags || showInlineBadges;

  const favButton = onToggleFavorite ? (
    <button
      type="button"
      className={`product-fav-btn${isFavorite ? " active" : ""}${!showImage ? " inline" : ""}`}
      aria-pressed={isFavorite}
      aria-label={isFavorite ? (ar ? "إزالة من المفضلة" : "Remove from favorites") : (ar ? "إضافة إلى المفضلة" : "Add to favorites")}
      title={isFavorite ? (ar ? "في المفضلة" : "In favorites") : (ar ? "أضف للمفضلة" : "Add to favorites")}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onToggleFavorite(product._id);
      }}
    >
      <Heart aria-hidden="true" />
    </button>
  ) : null;

  return (
    <article
      ref={cardRef}
      className={`product-card${!product.available ? " unavailable" : ""}${!showImage ? " no-image" : ""}${inView ? " is-visible" : ""}`}
      style={{ "--item-index": index % 3 } as React.CSSProperties}
    >
      {showImage && (
        <div className="product-art">
          <SmartImage
            src={product.image}
            alt={t(product.name)}
            width={400}
            height={300}
            loading="lazy"
            decoding="async"
            fallback={isDrink ? <Coffee aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          />
          {hasDiscount && discount && (
            <span className="discount-badge">
              {discount.type === "percentage"
                ? `-${discount.value}%`
                : `-${formatMoney(discount.value, language)}`}
            </span>
          )}
          {favButton}
          {!product.available && <b>{getCopy(language).unavailable}</b>}
        </div>
      )}
      <div className="product-body">
        {!showImage && favButton && (
          <div className="product-no-image-head">
            {categoryName ? <span className="product-category">{t(categoryName)}</span> : <span />}
            {favButton}
          </div>
        )}
        {showImage && categoryName && <span className="product-category">{t(categoryName)}</span>}
        {hasMetaRow && (
          <div className="tags">
            {showInlineBadges && hasDiscount && discount && (
              <i className="inline-discount-badge">
                {discount.type === "percentage"
                  ? `-${discount.value}%`
                  : `-${formatMoney(discount.value, language)}`}
              </i>
            )}
            {showInlineBadges && !product.available && (
              <i className="inline-unavailable-badge">{getCopy(language).unavailable}</i>
            )}
            {showSmartBadges && product.smartBadges?.map((badge) => {
              const meta = SMART_BADGE_META[badge];
              if (!meta) return null;
              return (
                <i key={badge} className={meta.className}>
                  {badge === "most_ordered" && <Flame aria-hidden="true" />}
                  {badge === "most_viewed" && <Eye aria-hidden="true" />}
                  {badge === "new" && <Sparkles aria-hidden="true" />}
                  {language === "ar" ? meta.ar : meta.en}
                </i>
              );
            })}
            {product.tags?.map((tag, index) => <i key={index}>{t(tag)}</i>)}
          </div>
        )}
        <h3>
          <button
            type="button"
            className="product-card-trigger"
            onClick={() => onOpen(product)}
          >
            {t(product.name)}
          </button>
        </h3>
        <p>{t(product.description)}</p>
        <div className="price">
          <div className="price-values">
            <span>
              {hasRequiredOptions && hasPriceVariants && (
                <small className="price-from">{ar ? "يبدأ من" : "From"}</small>
              )}
              <strong>{formatMoney(product.basePrice, language)}</strong>
              {product.salesUnit === "kg" && <small>{language === "ar" ? "للكيلو" : "per kg"}</small>}
            </span>
            {product.oldPrice && <del>{formatMoney(product.oldPrice, language)}</del>}
          </div>
          {canQuickAdd && cartQuantity > 0 && onQuickChangeQty ? (
            <div className="card-qty-stepper" onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
              <button
                type="button"
                aria-label={ar ? "تقليل الكمية" : "Decrease quantity"}
                onClick={() => {
                  const next = round2(cartQuantity - step);
                  onQuickChangeQty(next > 0 ? next : 0, product);
                }}
              >
                <Minus aria-hidden="true" />
              </button>
              <span aria-live="polite">{cartQuantity}</span>
              <button
                type="button"
                aria-label={ar ? "زيادة الكمية" : "Increase quantity"}
                onClick={() => onQuickChangeQty(Math.min(1000, round2(cartQuantity + step)), product)}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          ) : canQuickAdd ? (
            <button
              type="button"
              className="card-quick-add"
              aria-label={ar ? `إضافة ${t(product.name)} إلى السلة` : `Add ${t(product.name)} to cart`}
              onPointerDown={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onQuickAdd?.(product);
              }}
            >
              <Plus aria-hidden="true" />
              <span>{ar ? "أضف" : "Add"}</span>
            </button>
          ) : product.available ? (
            <span className="card-choose-pill" aria-hidden="true">
              <span>{chooseLabel}</span>
              <ChooseArrow aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
});
