import { createPortal } from "react-dom";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuX as X,
} from "react-icons/lu";
import type { Language } from "../types";

type Props = {
  asPage?: boolean;
  language?: Language;
  showImage?: boolean;
  onClose?: () => void;
};

export function ProductSkeletonInner({
  asPage = false,
  language = "ar",
  showImage = true,
  onClose,
}: Props) {
  const ar = language === "ar";
  return (
    <>
      {!asPage && (
        <div className="modal-drag-handle" aria-hidden="true">
          <span className="modal-drag-pill" />
        </div>
      )}
      {!asPage && (
        <div className="modal-top-actions">
          <span className="skeleton skeleton-modal-icon" aria-hidden="true" />
          {onClose ? (
            <button
              type="button"
              className="close-button"
              onClick={onClose}
              aria-label={ar ? "إغلاق" : "Close"}
            >
              <X aria-hidden="true" />
            </button>
          ) : (
            <span className="skeleton skeleton-modal-icon" aria-hidden="true" />
          )}
        </div>
      )}

      {showImage && (
        <div className="modal-art has-photo skeleton-product-art" aria-hidden="true">
          <div className="skeleton skeleton-product-art-fill" />
        </div>
      )}

      <div className="modal-body skeleton-product-body" aria-hidden="true">
        <div className="skeleton skeleton-line skeleton-prod-kicker" />
        <div className="skeleton skeleton-line skeleton-prod-title" />
        <div className="skeleton-prod-price-row">
          <div className="skeleton skeleton-line skeleton-prod-price" />
          <div className="skeleton skeleton-line skeleton-prod-old-price" />
        </div>
        <div className="skeleton-prod-desc">
          <div className="skeleton skeleton-line skeleton-line-full" />
          <div className="skeleton skeleton-line skeleton-line-md" />
        </div>

        <div className="skeleton-prod-group">
          <div className="skeleton skeleton-line skeleton-prod-label" />
          <div className="skeleton-prod-pills">
            <div className="skeleton skeleton-prod-pill" />
            <div className="skeleton skeleton-prod-pill is-wide" />
            <div className="skeleton skeleton-prod-pill" />
          </div>
        </div>

        <div className="skeleton-prod-group">
          <div className="skeleton skeleton-line skeleton-prod-label" />
          <div className="skeleton skeleton-prod-stepper" />
        </div>

        <div className="skeleton-prod-group">
          <div className="skeleton skeleton-line skeleton-prod-label" />
          <div className="skeleton skeleton-prod-textarea" />
        </div>

        {!asPage && (
          <div className="modal-related-section">
            <div className="skeleton skeleton-line skeleton-prod-label" />
            <div className="modal-related-rail">
              {[1, 2, 3].map((idx) => (
                <div className="modal-related-card skeleton-related-mini" key={idx}>
                  {showImage && <span className="skeleton modal-related-thumb" />}
                  <span className="modal-related-info">
                    <span className="skeleton skeleton-line skeleton-line-md" />
                    <span className="skeleton skeleton-line skeleton-line-xs" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="product-action-bar skeleton-prod-action-bar">
          <div className="skeleton-prod-total">
            <div className="skeleton skeleton-line skeleton-line-xs" />
            <div className="skeleton skeleton-line skeleton-prod-price" />
          </div>
          <div className="skeleton skeleton-prod-cta" />
        </div>
      </div>
    </>
  );
}

export function ProductSkeleton({
  asPage = false,
  language = "ar",
  showImage = true,
  onClose,
}: Props) {
  const ar = language === "ar";
  const BackArrow = ar ? ArrowRight : ArrowLeft;
  const label = ar ? "جارٍ تحميل تفاصيل الصنف…" : "Loading product details…";
  const cardInner = (
    <ProductSkeletonInner asPage={asPage} language={language} showImage={showImage} onClose={onClose} />
  );

  if (asPage) {
    return (
      <section
        className="product-page product-skeleton-page"
        dir={ar ? "rtl" : "ltr"}
        role="status"
        aria-busy="true"
        aria-label={label}
      >
        <div className="subpage-topbar">
          {onClose ? (
            <button type="button" className="subpage-back-btn" onClick={onClose}>
              <BackArrow aria-hidden="true" />
              <span>{ar ? "العودة" : "Back"}</span>
            </button>
          ) : (
            <div className="skeleton skeleton-back-pill" aria-hidden="true" />
          )}
          <div className="subpage-topbar-actions" aria-hidden="true">
            <div className="skeleton skeleton-subpage-icon" />
            <div className="skeleton skeleton-subpage-icon" />
          </div>
        </div>

        <article className={`product-page-card${!showImage ? " modal-no-image" : ""}`}>
          {cardInner}
        </article>

        <section className="related-products" aria-hidden="true">
          <div className="related-products-head">
            <div className="skeleton skeleton-line skeleton-prod-kicker" />
            <div className="skeleton skeleton-line skeleton-line-title" />
          </div>
          <div className="product-grid related-products-grid skeleton-related-grid">
            {[1, 2, 3, 4].map((idx) => (
              <article className="skeleton-card" key={idx}>
                {showImage && <div className="skeleton skeleton-card-art" />}
                <div className="skeleton-card-body">
                  <div className="skeleton skeleton-line skeleton-line-xs" />
                  <div className="skeleton skeleton-line skeleton-line-md" />
                  <div className="skeleton-card-foot">
                    <div className="skeleton skeleton-line skeleton-line-price" />
                    <div className="skeleton skeleton-card-view-btn" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    );
  }

  const overlay = (
    <div
      dir={ar ? "rtl" : "ltr"}
      className="overlay"
      onClick={onClose}
    >
      <div
        className={`modal product-skeleton-modal${!showImage ? " modal-no-image" : ""}`}
        role="status"
        aria-busy="true"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
      >
        {cardInner}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(overlay, document.body) : overlay;
}
