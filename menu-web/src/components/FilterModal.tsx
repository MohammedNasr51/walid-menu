import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  LuArrowUpDown as ArrowUpDown,
  LuCheck as Check,
  LuHeart as Heart,
  LuRotateCcw as RotateCcw,
  LuSlidersHorizontal as SlidersHorizontal,
  LuX as X,
} from "react-icons/lu";
import { useFocusTrap } from "../hooks/useFocusTrap";
import type { ProductSort, ProductUnitFilter } from "../productSearch";
import type { Language, SmartBadgeKey } from "../types";

type Props = {
  open: boolean;
  language: Language;
  resultCount: number;
  activeFilterCount: number;
  availableOnly: boolean;
  discountedOnly: boolean;
  featuredOnly: boolean;
  favoritesOnly: boolean;
  activeFavoriteCount: number;
  smartBadgeFilter: SmartBadgeKey | "all";
  availableSmartBadges: Set<SmartBadgeKey>;
  salesUnitFilter: ProductUnitFilter;
  hasKgProducts: boolean;
  sortBy: ProductSort;
  onToggleAvailable: () => void;
  onToggleDiscounted: () => void;
  onToggleFeatured: () => void;
  onToggleFavorites: () => void;
  onChangeSmartBadge: (next: SmartBadgeKey | "all") => void;
  onChangeSalesUnit: (next: ProductUnitFilter) => void;
  onChangeSort: (next: ProductSort) => void;
  onReset: () => void;
  onClose: () => void;
};

export function FilterModal({
  open,
  language,
  resultCount,
  activeFilterCount,
  availableOnly,
  discountedOnly,
  featuredOnly,
  favoritesOnly,
  activeFavoriteCount,
  smartBadgeFilter,
  availableSmartBadges,
  salesUnitFilter,
  hasKgProducts,
  sortBy,
  onToggleAvailable,
  onToggleDiscounted,
  onToggleFeatured,
  onToggleFavorites,
  onChangeSmartBadge,
  onChangeSalesUnit,
  onChangeSort,
  onReset,
  onClose,
}: Props) {
  const ar = language === "ar";
  const dialogRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(open);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setIsClosing(false);
      return;
    }
    if (!rendered) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof window === "undefined") {
      setRendered(false);
      setIsClosing(false);
      return;
    }
    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setIsClosing(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!rendered) return null;

  const sortOptions: Array<{ value: ProductSort; ar: string; en: string }> = [
    { value: "default", ar: "الترتيب الافتراضي", en: "Default order" },
    { value: "price-asc", ar: "السعر: الأقل أولًا", en: "Price: Low to High" },
    { value: "price-desc", ar: "السعر: الأعلى أولًا", en: "Price: High to Low" },
    { value: "featured", ar: "المميزة أولًا", en: "Featured first" },
    { value: "name-asc", ar: "الاسم (أ – ي)", en: "Name (A–Z)" },
  ];

  const hasSmartBadges =
    availableSmartBadges.has("most_ordered") ||
    availableSmartBadges.has("most_viewed") ||
    availableSmartBadges.has("new");

  const node = (
    <div
      className={`filter-modal-overlay${isClosing ? " is-closing" : ""}`}
      dir={ar ? "rtl" : "ltr"}
      onMouseDown={() => !isClosing && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`filter-modal-sheet${isClosing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="filter-modal-head">
          <div className="filter-modal-title-wrap">
            <span className="filter-modal-icon" aria-hidden="true">
              <SlidersHorizontal />
            </span>
            <div>
              <h2 id="filter-modal-title">{ar ? "فلترة وترتيب المنيو" : "Filter & Sort Menu"}</h2>
              <small>
                {ar
                  ? `${resultCount} صنف مطابق حاليًا`
                  : `${resultCount} matching ${resultCount === 1 ? "item" : "items"}`}
              </small>
            </div>
          </div>
          <button
            type="button"
            className="filter-modal-close"
            onClick={onClose}
            aria-label={ar ? "إغلاق" : "Close"}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="filter-modal-body">
          <section className="filter-group" aria-labelledby="filter-sort-heading">
            <h3 id="filter-sort-heading">
              <ArrowUpDown aria-hidden="true" />
              <span>{ar ? "الترتيب حسب" : "Sort by"}</span>
            </h3>
            <div className="filter-option-grid" role="radiogroup" aria-labelledby="filter-sort-heading">
              {sortOptions.map((option) => {
                const selected = sortBy === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`filter-pill-option${selected ? " is-active" : ""}`}
                    onClick={() => onChangeSort(option.value)}
                  >
                    <span>{ar ? option.ar : option.en}</span>
                    {selected && <Check className="filter-pill-check" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="filter-group" aria-labelledby="filter-toggles-heading">
            <h3 id="filter-toggles-heading">{ar ? "خيارات الفلترة" : "Filter options"}</h3>
            <div className="filter-toggle-wrap">
              <button
                type="button"
                className={`filter-pill-option${availableOnly ? " is-active" : ""}`}
                aria-pressed={availableOnly}
                onClick={onToggleAvailable}
              >
                <span>{ar ? "متوفر الآن" : "Available now"}</span>
                {availableOnly && <Check className="filter-pill-check" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className={`filter-pill-option${discountedOnly ? " is-active" : ""}`}
                aria-pressed={discountedOnly}
                onClick={onToggleDiscounted}
              >
                <span>{ar ? "خصومات" : "On sale"}</span>
                {discountedOnly && <Check className="filter-pill-check" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className={`filter-pill-option${featuredOnly ? " is-active" : ""}`}
                aria-pressed={featuredOnly}
                onClick={onToggleFeatured}
              >
                <span>{ar ? "مميز" : "Featured"}</span>
                {featuredOnly && <Check className="filter-pill-check" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className={`filter-pill-option filter-pill-fav${favoritesOnly ? " is-active" : ""}`}
                aria-pressed={favoritesOnly}
                onClick={onToggleFavorites}
              >
                <Heart aria-hidden="true" />
                <span>{ar ? "المفضلة" : "Favorites"}</span>
                {activeFavoriteCount > 0 && <b>{activeFavoriteCount}</b>}
                {favoritesOnly && <Check className="filter-pill-check" aria-hidden="true" />}
              </button>
              {hasKgProducts && (
                <button
                  type="button"
                  className={`filter-pill-option${salesUnitFilter === "kg" ? " is-active" : ""}`}
                  aria-pressed={salesUnitFilter === "kg"}
                  onClick={() => onChangeSalesUnit(salesUnitFilter === "kg" ? "all" : "kg")}
                >
                  <span>{ar ? "يُباع بالكيلو" : "Sold by kg"}</span>
                  {salesUnitFilter === "kg" && <Check className="filter-pill-check" aria-hidden="true" />}
                </button>
              )}
            </div>
          </section>

          {hasSmartBadges && (
            <section className="filter-group" aria-labelledby="filter-badges-heading">
              <h3 id="filter-badges-heading">{ar ? "أبرز الاختيارات" : "Highlights"}</h3>
              <div className="filter-toggle-wrap">
                {availableSmartBadges.has("most_ordered") && (
                  <button
                    type="button"
                    className={`filter-pill-option${smartBadgeFilter === "most_ordered" ? " is-active" : ""}`}
                    aria-pressed={smartBadgeFilter === "most_ordered"}
                    onClick={() => onChangeSmartBadge(smartBadgeFilter === "most_ordered" ? "all" : "most_ordered")}
                  >
                    <span>{ar ? "الأكثر طلبًا" : "Most ordered"}</span>
                    {smartBadgeFilter === "most_ordered" && <Check className="filter-pill-check" aria-hidden="true" />}
                  </button>
                )}
                {availableSmartBadges.has("most_viewed") && (
                  <button
                    type="button"
                    className={`filter-pill-option${smartBadgeFilter === "most_viewed" ? " is-active" : ""}`}
                    aria-pressed={smartBadgeFilter === "most_viewed"}
                    onClick={() => onChangeSmartBadge(smartBadgeFilter === "most_viewed" ? "all" : "most_viewed")}
                  >
                    <span>{ar ? "الأكثر مشاهدة" : "Most viewed"}</span>
                    {smartBadgeFilter === "most_viewed" && <Check className="filter-pill-check" aria-hidden="true" />}
                  </button>
                )}
                {availableSmartBadges.has("new") && (
                  <button
                    type="button"
                    className={`filter-pill-option${smartBadgeFilter === "new" ? " is-active" : ""}`}
                    aria-pressed={smartBadgeFilter === "new"}
                    onClick={() => onChangeSmartBadge(smartBadgeFilter === "new" ? "all" : "new")}
                  >
                    <span>{ar ? "جديد" : "New arrivals"}</span>
                    {smartBadgeFilter === "new" && <Check className="filter-pill-check" aria-hidden="true" />}
                  </button>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="filter-modal-foot">
          <button
            type="button"
            className="filter-reset-btn"
            disabled={activeFilterCount === 0}
            onClick={onReset}
          >
            <RotateCcw aria-hidden="true" />
            <span>{ar ? "إعادة ضبط" : "Reset"}</span>
          </button>
          <button type="button" className="order-add filter-apply-btn" onClick={onClose}>
            <span>
              {ar
                ? `عرض النتائج (${resultCount})`
                : `Show ${resultCount} ${resultCount === 1 ? "result" : "results"}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(node, document.body) : node;
}
