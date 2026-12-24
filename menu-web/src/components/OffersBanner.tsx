import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuMaximize2 as Maximize2,
  LuMinus as Minus,
  LuPause as Pause,
  LuPlay as Play,
  LuPlus as Plus,
  LuShoppingBag as ShoppingBag,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import { A11y, Autoplay, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/pagination";
import { maxOfferQuantity } from "../cart";
import type { Language, Offer, Translate } from "../types";
import { formatMoney } from "../utils";
import { SmartImage } from "./SmartImage";

type Props = {
  offers: Offer[]; language: Language; t: Translate;
  onChoose: (offer: Offer) => void; error?: string;
  offerQuantities?: Map<string, number>;
  onChangeQty?: (offer: Offer, nextQty: number) => void;
  onReady?: () => void;
};

function getOfferPromoText(offer: Offer, language: Language, customBadge: string): string {
  const ar = language === "ar";
  if (customBadge) return customBadge;
  if (offer.discount?.type === "percentage" && offer.discount.value > 0) {
    const pct = Math.round(offer.discount.value);
    return ar ? `وفر ${pct}%` : `${pct}% OFF`;
  }
  if (offer.regularTotal > offer.offerTotal && offer.regularTotal > 0) {
    const pct = Math.round(((offer.regularTotal - offer.offerTotal) / offer.regularTotal) * 100);
    if (pct >= 1) {
      return ar ? `وفر ${pct}%` : `${pct}% OFF`;
    }
  }
  return ar ? "عرض خاص" : "SPECIAL OFFER";
}

export function OffersBanner({ offers, language, t, onChoose, error, offerQuantities, onChangeQty, onReady }: Props) {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOffer, setLightboxOffer] = useState<Offer | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [autoplayPaused, setAutoplayPaused] = useState(prefersReducedMotion);
  const ar = language === "ar";

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    const autoplay = swiperRef.current?.autoplay;
    if (!autoplay) return;
    if (autoplayPaused || lightboxOffer) autoplay.stop();
    else autoplay.start();
  }, [autoplayPaused, lightboxOffer]);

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
      if (!autoplayPaused) swiperRef.current?.autoplay?.start();
    };
  }, [lightboxOffer, autoplayPaused]);

  if (!offers.length) return null;

  const hasMultiple = offers.length > 1;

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
        observer
        observeParents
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
          const customBadge = t(offer.badge).trim();
          const promoText = getOfferPromoText(offer, language, customBadge);
          const limitedText = ar ? "لفترة محدودة" : "Limited time";
          return (
            <SwiperSlide key={offer._id}>
              <div className="offer-slide-frame">
                <div
                  className="offer-promo-badge"
                  aria-label={`${promoText} — ${limitedText}`}
                >
                  <span className="offer-promo-tab">{limitedText}</span>
                  <div className="offer-promo-bubble">
                    <strong>{promoText}</strong>
                  </div>
                </div>
                <div className={`offer-slide${offer.image ? " has-photo" : ""}`}>
                  <div className="offer-copy">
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
                    {(() => {
                      const inCartQty = offerQuantities?.get(offer._id) ?? 0;
                      const maxQty = maxOfferQuantity(offer.items);
                      if (inCartQty > 0 && onChangeQty) {
                        return (
                          <div className="offer-qty-stepper" aria-label={ar ? "كمية العرض في السلة" : "Offer quantity in cart"}>
                            <button
                              type="button"
                              aria-label={ar ? "تقليل الكمية" : "Decrease quantity"}
                              onClick={() => onChangeQty(offer, inCartQty - 1)}
                            >
                              <Minus aria-hidden="true" />
                            </button>
                            <span aria-live="polite">{inCartQty}</span>
                            <button
                              type="button"
                              aria-label={ar ? "زيادة الكمية" : "Increase quantity"}
                              disabled={inCartQty >= maxQty}
                              onClick={() => onChangeQty(offer, Math.min(maxQty, inCartQty + 1))}
                            >
                              <Plus aria-hidden="true" />
                            </button>
                          </div>
                        );
                      }
                      return (
                        <button type="button" onClick={() => onChoose(offer)}>
                          <ShoppingBag aria-hidden="true" />
                          {ar ? "أضف العرض للسلة" : "Add offer to cart"}
                        </button>
                      );
                    })()}
                  </div>
                </div>
                <div className={`offer-art${offer.image && !failedImages[offer._id] ? " has-photo" : ""}`}>
                  {offer.image && !failedImages[offer._id] ? (
                    <>
                      <SmartImage
                        src={offer.image}
                        alt={offerTitle}
                        width={640}
                        height={420}
                        loading={offerIndex === 0 ? "eager" : "lazy"}
                        decoding="async"
                        onClick={() => setLightboxOffer(offer)}
                        onError={() => setFailedImages((prev) => ({ ...prev, [offer._id]: true }))}
                        fallback={<Sparkles aria-hidden="true" />}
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
          <button
            type="button"
            className={`offer-autoplay-btn${autoplayPaused ? " is-paused" : ""}`}
            aria-pressed={autoplayPaused}
            onClick={() => setAutoplayPaused((paused) => !paused)}
            aria-label={
              autoplayPaused
                ? (ar ? "تشغيل العرض التلقائي" : "Resume offers slideshow")
                : (ar ? "إيقاف العرض التلقائي" : "Pause offers slideshow")
            }
            title={
              autoplayPaused
                ? (ar ? "تشغيل" : "Play")
                : (ar ? "إيقاف مؤقت" : "Pause")
            }
          >
            {autoplayPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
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
              <X aria-hidden="true" />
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
