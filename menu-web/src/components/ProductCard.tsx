import { LuArrowUpLeft as ArrowUpLeft, LuArrowUpRight as ArrowUpRight, LuCoffee as Coffee, LuSparkles as Sparkles } from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, LocalizedText, Product, Translate } from "../types";
import { formatMoney } from "../utils";

type Props = { product: Product; language: Language; t: Translate; categoryName?: LocalizedText; showImage?: boolean; index?: number; onOpen: () => void };

export function ProductCard({ product, language, t, categoryName, showImage = true, index = 0, onOpen }: Props) {
  const isDrink = /drink|latte|coffee|shake|matcha/i.test(product.name.en);
  const Arrow = language === "ar" ? ArrowUpLeft : ArrowUpRight;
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
        {categoryName && <span className="product-category">{t(categoryName)}</span>}
        <div className="tags">
          {product.tags?.map((tag, index) => <i key={index}>{t(tag)}</i>)}
        </div>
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
