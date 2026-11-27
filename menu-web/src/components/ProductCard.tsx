import { ChevronLeft, ChevronRight, Coffee, Sparkles } from "lucide-react";
import { getCopy } from "../copy";
import type { Language, Product, Translate } from "../types";
import { formatMoney } from "../utils";

type Props = { product: Product; language: Language; t: Translate; showImage?: boolean; index?: number; onOpen: () => void };

export function ProductCard({ product, language, t, showImage = true, index = 0, onOpen }: Props) {
  const isDrink = /drink|latte|coffee|shake|matcha/i.test(product.name.en);
  const Arrow = language === "ar" ? ChevronLeft : ChevronRight;
  const discount = product.discount;

  return (
    <button
      className={`product-card ${!product.available ? "unavailable" : ""}`}
      style={{ "--item-index": index } as React.CSSProperties}
      onClick={onOpen}
    >
      <div className="product-art">
        {showImage && product.image
          ? <img src={product.image} alt="" loading="lazy" />
          : isDrink ? <Coffee aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
        {discount && discount.type !== "none" && discount.value > 0 && (
          <span className="discount-badge">
            {discount.type === "percentage"
              ? `-${discount.value}%`
              : `-${formatMoney(discount.value, language)}`}
          </span>
        )}
        {!product.available && <b>{getCopy(language).unavailable}</b>}
      </div>
      <div className="product-body">
        <div className="tags">
          {product.tags?.map((tag, index) => <i key={index}>{t(tag)}</i>)}
        </div>
        <h3>{t(product.name)}</h3>
        <p>{t(product.description)}</p>
        <div className="price">
          <strong>{formatMoney(product.basePrice, language)}</strong>
          {product.oldPrice && <del>{formatMoney(product.oldPrice, language)}</del>}
          <Arrow aria-hidden="true" />
        </div>
      </div>
    </button>
  );
}
