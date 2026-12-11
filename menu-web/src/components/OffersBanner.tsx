import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuMaximize2 as Maximize2,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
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
  const [lightboxOffer, setLightboxOffer] = useState<Offer | null>(null);
  const ar = language === "ar";

  useEffect(() => {
    if (!lightboxOffer) return;
    swiperRef.current?.autoplay?.stop();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOffer(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      swiperRef.current?.autoplay?.start();
    };
  }, [lightboxOffer]);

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
        {offers.map((offer, offerIndex) => {
          const offerTitle = t(offer.title);
          return (
            <SwiperSlide key={offer._id}>
              <div className={`offer-slide${offer.image ? " has-photo" : ""}`}>
                <div className="offer-copy">
                  <span className="offer-eyebrow">{t(offer.badge) || (ar ? "عرض خاص" : "Special offer")}</span>
                  <h2>{offerTitle}</h2>
                  {t(offer.description) && <p>{t(offer.description)}</p>}
                  {offer.items.length > 0 && (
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
                  )}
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
                <div className={`offer-art${offer.image ? " has-photo" : ""}`}>
                  {offer.image ? (
                    <>
                      <img
                        src={offer.image}
                        alt={offerTitle}
                        loading={offerIndex === 0 ? "eager" : "lazy"}
                        decoding="async"
                        onClick={() => setLightboxOffer(offer)}
                      />
                      <button
                        type="button"
                        className="modal-zoom-btn offer-zoom-btn"
                        onClick={() => setLightboxOffer(offer)}
                        aria-label={ar ? `عرض صورة العرض ${offerTitle} كاملة` : `View full photo of ${offerTitle}`}
                      >
                        <Maximize2 aria-hidden="true" />
                        <span>{ar ? "عرض كاملة" : "Full photo"}</span>
                      </button>
                    </>
                  ) : (
                    <Sparkles aria-hidden="true" />
                  )}
                </div>
              </div>
            </SwiperSlide>
          );
        })}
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

      {lightboxOffer && lightboxOffer.image && (() => {
        const lightbox = (
          <div
            className="photo-lightbox"
            dir={ar ? "rtl" : "ltr"}
            role="dialog"
            aria-modal="true"
            aria-label={t(lightboxOffer.title)}
            onClick={() => setLightboxOffer(null)}
          >
            <button
              type="button"
              className="photo-lightbox-close"
              onClick={() => setLightboxOffer(null)}
              aria-label={ar ? "إغلاق" : "Close"}
            >
              <X />
            </button>
            <figure className="photo-lightbox-frame" onClick={(event) => event.stopPropagation()}>
              <img src={lightboxOffer.image} alt={t(lightboxOffer.title)} />
              <figcaption className="photo-lightbox-meta">
                <div className="photo-lightbox-title">
                  <strong>{t(lightboxOffer.title)}</strong>
                  <span>{formatMoney(lightboxOffer.offerTotal, language)}</span>
                </div>
                <button
                  type="button"
                  className="photo-lightbox-cta"
                  onClick={() => {
                    const chosen = lightboxOffer;
                    setLightboxOffer(null);
                    onChoose(chosen);
                  }}
                >
                  <ShoppingBag aria-hidden="true" />
                  <span>{ar ? "أضف العرض للسلة" : "Add offer to cart"}</span>
                </button>
              </figcaption>
            </figure>
          </div>
        );
        return typeof document !== "undefined" ? createPortal(lightbox, document.body) : lightbox;
      })()}
    </section>
  );
}
