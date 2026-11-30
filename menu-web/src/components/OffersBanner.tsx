import { useRef, useState } from "react";
import { LuChevronLeft as ChevronLeft, LuChevronRight as ChevronRight, LuShoppingBag as ShoppingBag, LuSparkles as Sparkles } from "react-icons/lu";
import { A11y, Autoplay, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/pagination";
import type { Language, Offer, Translate } from "../types";
import { formatMoney } from "../utils";

type Props = {
  offers: Offer[]; language: Language; t: Translate;
  onChoose: (offer: Offer) => void; error?: string;
};

export function OffersBanner({ offers, language, t, onChoose, error }: Props) {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const ar = language === "ar";

  if (!offers.length) return null;

  const hasMultiple = offers.length > 1;
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PrevIcon = ar ? ChevronRight : ChevronLeft;
  const NextIcon = ar ? ChevronLeft : ChevronRight;

  return (
    <section className="offers-banner" aria-label={ar ? "العروض الحالية" : "Current offers"}>
      <Swiper
        key={`${language}-${offers.length}`}
        className="offers-swiper"
        dir={ar ? "rtl" : "ltr"}
        modules={[Autoplay, Pagination, A11y]}
        slidesPerView={1}
        spaceBetween={16}
        speed={650}
        loop={offers.length >= 3}
        rewind={offers.length === 2}
        grabCursor={hasMultiple}
        autoplay={
          hasMultiple && !prefersReducedMotion
            ? { delay: 5000, disableOnInteraction: false, pauseOnMouseEnter: true }
            : false
        }
        pagination={hasMultiple ? { clickable: true } : false}
        onSwiper={(instance) => { swiperRef.current = instance; }}
        onSlideChange={(instance) => setActiveIndex(instance.realIndex)}
        onRealIndexChange={(instance) => setActiveIndex(instance.realIndex)}
      >
        {offers.map((offer) => (
          <SwiperSlide key={offer._id}>
            <div className="offer-slide">
              <div className="offer-copy">
                <span className="offer-eyebrow">{t(offer.badge) || (ar ? "عرض خاص" : "Special offer")}</span>
                <h2>{t(offer.title)}</h2>
                {t(offer.description) && <p>{t(offer.description)}</p>}
                <div className="offer-includes">
                  {offer.items.map((item, itemIndex) => (
                    <span key={`${item.productId}-${itemIndex}`}>
                      {item.quantity}{" "}
                      {item.salesUnit === "kg"
                        ? (ar ? "كجم" : "kg")
                        : (ar ? "قطعة" : item.quantity === 1 ? "piece" : "pieces")}{" "}
                      {t(item.productName)}
                    </span>
                  ))}
                </div>
                <div className="offer-action-row">
                  <div className="offer-price">
                    {offer.discountAmount > 0 && <del>{formatMoney(offer.regularTotal, language)}</del>}
                    <strong>{formatMoney(offer.offerTotal, language)}</strong>
                  </div>
                  <button type="button" onClick={() => onChoose(offer)}>
                    <ShoppingBag aria-hidden="true" />
                    {ar ? "أضف العرض للسلة" : "Add offer to cart"}
                  </button>
                </div>
              </div>
              <div className="offer-art">
                {offer.image ? <img src={offer.image} alt="" /> : <Sparkles aria-hidden="true" />}
              </div>
            </div>
          </SwiperSlide>
        ))}
      </Swiper>

      {hasMultiple && (
        <div className="offer-controls">
          <button
            type="button"
            onClick={() => swiperRef.current?.slidePrev()}
            aria-label={ar ? "العرض السابق" : "Previous offer"}
          >
            <PrevIcon aria-hidden="true" />
          </button>
          <span>{(activeIndex % offers.length) + 1} / {offers.length}</span>
          <button
            type="button"
            onClick={() => swiperRef.current?.slideNext()}
            aria-label={ar ? "العرض التالي" : "Next offer"}
          >
            <NextIcon aria-hidden="true" />
          </button>
        </div>
      )}

      {error && <p className="offer-error" role="alert">{error}</p>}
    </section>
  );
}
