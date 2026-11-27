import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { getCopy } from "../copy";
import type { Language, Product, Translate } from "../types";
import { formatMoney } from "../utils";

type Props = { product: Product; language: Language; t: Translate; onClose: () => void };

export function ProductModal({ product, language, t, onClose }: Props) {
  const [priceDelta, setPriceDelta] = useState(0);
  const text = getCopy(language);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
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
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="product-title">
        <button className="close-button" onClick={onClose} aria-label={text.close}><X /></button>
        <div className="modal-art">
          {product.image ? <img src={product.image} alt="" /> : <Sparkles aria-hidden="true" />}
        </div>
        <div className="modal-body">
          <span className="eyebrow">{text.details}</span>
          <h2 id="product-title">{t(product.name)}</h2>
          <p>{t(product.description)}</p>
          {product.variantGroups?.map((group) => (
            <fieldset key={t(group.name)}>
              <legend>{t(group.name)}</legend>
              {group.choices.map((choice) => (
                <label key={t(choice.name)}>
                  <input type="radio" name={t(group.name)} onChange={() => setPriceDelta(choice.priceDelta)} />
                  {t(choice.name)} <small>+ {formatMoney(choice.priceDelta, language)}</small>
                </label>
              ))}
            </fieldset>
          ))}
          <div className="modal-total">
            <span>{text.displayedPrice}</span>
            <strong>{formatMoney(product.basePrice + priceDelta, language)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
