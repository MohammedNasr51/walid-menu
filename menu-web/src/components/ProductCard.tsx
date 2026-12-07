import { useEffect, useRef, useState } from "react";
import {
  LuArrowUpLeft as ArrowUpLeft,
  LuArrowUpRight as ArrowUpRight,
  LuCoffee as Coffee,
  LuEye as Eye,
  LuFlame as Flame,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, LocalizedText, Product, SmartBadgeKey, Translate } from "../types";
import { formatMoney } from "../utils";

type Props = { product: Product; language: Language; t: Translate; categoryName?: LocalizedText; showImage?: boolean; showSmartBadges?: boolean; index?: number; onOpen: () => void };

const SMART_BADGE_META: Record<SmartBadgeKey, { ar: string; en: string; className: string }> = {
  most_ordered: { ar: "الأكثر طلبًا", en: "Most ordered", className: "smart-badge smart-badge-ordered" },
  most_viewed: { ar: "الأكثر مشاهدة", en: "Most viewed", className: "smart-badge smart-badge-viewed" },
  new: { ar: "جديد", en: "New", className: "smart-badge smart-badge-new" },
};

function shouldAnimateOnScroll(): boolean {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return false;
  }
  return true;
}

export function ProductCard({ product, language, t, categoryName, showImage = true, showSmartBadges = true, index = 0, onOpen }: Props) {
  const isDrink = /drink|latte|coffee|shake|matcha/i.test(product.name.en);
  const Arrow = language === "ar" ? ArrowUpLeft : ArrowUpRight;
  const discount = product.discount;
  const cardRef = useRef<HTMLButtonElement>(null);
  const [inView, setInView] = useState(() => !shouldAnimateOnScroll());

  useEffect(() => {
    if (inView || !shouldAnimateOnScroll()) return;
    const node = cardRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView]);

  const hasDiscount = Boolean(discount && discount.type !== "none" && discount.value > 0);
  const hasSmartBadges = Boolean(showSmartBadges && product.smartBadges?.length);
  const hasTags = Boolean(product.tags?.length);
  const showInlineBadges = !showImage && (hasDiscount || !product.available);
  const hasMetaRow = hasSmartBadges || hasTags || showInlineBadges;

  return (
    <button
      ref={cardRef}
      className={`product-card${!product.available ? " unavailable" : ""}${!showImage ? " no-image" : ""}${inView ? " is-visible" : ""}`}
      style={{ "--item-index": index % 6 } as React.CSSProperties}
      onClick={onOpen}
    >
      {showImage && (
        <div className="product-art">
          {product.image
            ? <img src={product.image} alt={t(product.name)} loading="lazy" decoding="async" />
            : isDrink ? <Coffee aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {hasDiscount && discount && (
            <span className="discount-badge">
              {discount.type === "percentage"
                ? `-${discount.value}%`
                : `-${formatMoney(discount.value, language)}`}
            </span>
          )}
          {!product.available && <b>{getCopy(language).unavailable}</b>}
        </div>
      )}
      <div className="product-body">
        {categoryName && <span className="product-category">{t(categoryName)}</span>}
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
        <h3>{t(product.name)}</h3>
        <p>{t(product.description)}</p>
        <div className="price">
          <span><strong>{formatMoney(product.basePrice, language)}</strong>{product.salesUnit === "kg" && <small>{language === "ar" ? "للكيلو" : "per kg"}</small>}</span>
          {product.oldPrice && <del>{formatMoney(product.oldPrice, language)}</del>}
          <span className="product-open" aria-hidden="true"><Arrow /></span>
        </div>
      </div>
    </button>
  );
}
