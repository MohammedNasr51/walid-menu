import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuCheck as Check,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import type { Language, Theme } from "../types";

export const MENU_TOUR_STORAGE_KEY = "waleed-menu-tour-v1";

export type TourStepDef = {
  id: string;
  selector: string;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  /** True when the target element is dynamically mounted by onStepChange (e.g. sample product modal). */
  dynamicTarget?: boolean;
};

const TOUR_STEPS: TourStepDef[] = [
  {
    id: "categories",
    selector: ".category-sidebar",
    title: { ar: "تصفح الأقسام بسهولة", en: "Browse Categories Easily" },
    body: {
      ar: "تنقّل سريعًا بين أقسام المنيو المختلفة أو افتح دليل الأقسام للوصول مباشرة للصنف الذي تريده.",
      en: "Jump between menu categories or open the quick category explorer to find what you want faster.",
    },
  },
  {
    id: "search-filters",
    selector: '[data-tour="search-filters"]',
    title: { ar: "البحث والفلترة الذكية", en: "Smart Search & Filters" },
    body: {
      ar: "ابحث باسم أي منتج، أو اضغط «فلترة» لعرض المفضلة والخصومات والأكثر طلبًا وترتيب الأسعار.",
      en: "Search any item by name, or tap Filter for favorites, discounts, most ordered, and price sorting.",
    },
  },
  {
    id: "view-toggle",
    selector: '[data-tour="view-toggle"]',
    title: { ar: "تبديل طريقة العرض", en: "Switch Layout Mode" },
    body: {
      ar: "يمكنك التبديل بين العرض الشبكي بالصور الكبيرة أو عرض القائمة المختصر لتصفح أسرع.",
      en: "Switch between visual photo cards and a compact list layout whenever you prefer.",
    },
  },
  {
    id: "cart",
    selector: '[data-tour="cart"]',
    title: { ar: "السلة والطلب عبر واتساب", en: "Cart & WhatsApp Ordering" },
    body: {
      ar: "أضف أصنافك للسلة وخصّص الأحجام والإضافات بحرية، ثم اضغط هنا لمراجعة طلبك وإرساله على واتساب.",
      en: "Add items with your preferred sizes and extras, then tap here to review and send your order on WhatsApp.",
    },
  },
  {
    id: "share-menu",
    selector: '[data-tour="share"]',
    title: { ar: "مشاركة رابط المنيو", en: "Share the Full Menu" },
    body: {
      ar: "شارك رابط المنيو كاملًا مع أصدقائك أو عائلتك بضغطة واحدة من هنا.",
      en: "Share the full menu link with friends or family in a single tap from here.",
    },
  },
  {
    id: "share-product",
    selector: '[data-tour="product-share"]',
    dynamicTarget: true,
    title: { ar: "مشاركة منتج محدد", en: "Share Any Product" },
    body: {
      ar: "عند فتح أي منتج، اضغط على زر المشاركة هذا لإرسال رابط هذا الصنف مباشرة لأي شخص.",
      en: "When viewing any product, tap this Share button to send a direct link to that exact item.",
    },
  },
  {
    id: "feedback",
    selector: '[data-tour="feedback"]',
    title: { ar: "شاركنا رأيك في المنيو", en: "Share Your Feedback" },
    body: {
      ar: "رأيك يساعدنا على تطوير التجربة دائمًا؛ يمكنك تقييم المنيو وكتابة ملاحظاتك في ثوانٍ من هنا.",
      en: "Your feedback helps us improve — rate your e-menu experience or leave a quick note anytime here.",
    },
  },
];

export function hasCompletedMenuTour(): boolean {
  try {
    return window.localStorage.getItem(MENU_TOUR_STORAGE_KEY) === "done";
  } catch {
    return false;
  }
}

export function markMenuTourCompleted(): void {
  try {
    window.localStorage.setItem(MENU_TOUR_STORAGE_KEY, "done");
  } catch {
    /* Ignore storage errors in restricted environments. */
  }
}

type RectBox = {
  top: number;
  left: number;
  width: number;
  height: number;
};

type Props = {
  open: boolean;
  language: Language;
  theme: Theme;
  hasSampleProduct?: boolean;
  onStepChange?: (stepId: string | null) => void;
  onClose: () => void;
};

export function MenuTour({ open, language, theme, hasSampleProduct = false, onStepChange, onClose }: Props) {
  const ar = language === "ar";
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [cardHeight, setCardHeight] = useState(210);
  const cardRef = useRef<HTMLDivElement>(null);

  // Filter steps to only those whose target element currently exists and is visible
  // (plus dynamic targets like the sample product modal when products exist).
  const activeSteps = useMemo(() => {
    if (!open || typeof document === "undefined") return [];
    return TOUR_STEPS.filter((step) => {
      if (step.dynamicTarget) return hasSampleProduct;
      const el = document.querySelector<HTMLElement>(step.selector);
      if (!el) return false;
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
  }, [open, hasSampleProduct]);

  const safeIndex = Math.min(stepIndex, Math.max(0, activeSteps.length - 1));
  const currentStep = activeSteps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= activeSteps.length - 1;

  const finishTour = useCallback((scrollToTop = false) => {
    markMenuTourCompleted();
    setStepIndex(0);
    onStepChange?.(null);
    onClose();
    if (scrollToTop && typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }, [onClose, onStepChange]);

  const measureCurrentTarget = useCallback(() => {
    if (!open || !currentStep) {
      setRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(currentStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const box = el.getBoundingClientRect();
    const pad = 8;
    setRect({
      top: Math.max(6, box.top - pad),
      left: Math.max(6, box.left - pad),
      width: Math.min(window.innerWidth - 12, box.width + pad * 2),
      height: Math.min(window.innerHeight - 12, box.height + pad * 2),
    });
  }, [open, currentStep]);

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  // Auto-close if no valid targets are mounted
  useEffect(() => {
    if (open && activeSteps.length === 0) {
      finishTour();
    }
  }, [open, activeSteps.length, finishTour]);

  // Notify parent when active step changes (e.g. to open/close the sample product modal)
  useEffect(() => {
    onStepChange?.(open && currentStep ? currentStep.id : null);
  }, [open, currentStep, onStepChange]);

  // Scroll current target into view and measure
  useEffect(() => {
    if (!open || !currentStep) return;
    const scrollAndMeasure = () => {
      const el = document.querySelector<HTMLElement>(currentStep.selector);
      if (el && !currentStep.dynamicTarget) {
        const box = el.getBoundingClientRect();
        const inView = box.top >= 84 && box.bottom <= window.innerHeight - 90;
        if (!inView) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      measureCurrentTarget();
    };
    scrollAndMeasure();
    const rafId = window.requestAnimationFrame(measureCurrentTarget);
    const t0 = window.setTimeout(measureCurrentTarget, 60);
    const t1 = window.setTimeout(measureCurrentTarget, 190);
    const t2 = window.setTimeout(measureCurrentTarget, 480);

    let observer: MutationObserver | null = null;
    if (currentStep.dynamicTarget && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(() => {
        measureCurrentTarget();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    const onUpdate = () => measureCurrentTarget();
    window.addEventListener("scroll", onUpdate, true);
    window.addEventListener("resize", onUpdate);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      window.removeEventListener("scroll", onUpdate, true);
      window.removeEventListener("resize", onUpdate);
    };
  }, [open, currentStep, measureCurrentTarget]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const h = cardRef.current.getBoundingClientRect().height;
    if (h > 0) setCardHeight(h);
  }, [open, safeIndex, language]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        finishTour();
      } else if (event.key === (ar ? "ArrowLeft" : "ArrowRight") || event.key === "Enter") {
        if (isLast) finishTour(true);
        else setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
      } else if (event.key === (ar ? "ArrowRight" : "ArrowLeft")) {
        if (!isFirst) setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, ar, isFirst, isLast, activeSteps.length, finishTour]);

  if (!open || !currentStep || typeof document === "undefined") return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 390;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardWidth = Math.min(350, vw - 24);
  const gap = 14;

  let cardTop = Math.round((vh - cardHeight) / 2);
  let cardLeft = Math.round((vw - cardWidth) / 2);

  if (rect) {
    const spaceBelow = vh - (rect.top + rect.height);
    const spaceAbove = rect.top;
    if (spaceBelow >= cardHeight + gap + 12) {
      cardTop = rect.top + rect.height + gap;
    } else if (spaceAbove >= cardHeight + gap + 12) {
      cardTop = rect.top - cardHeight - gap;
    } else {
      cardTop = Math.max(12, Math.min(vh - cardHeight - 12, vh - cardHeight - 16));
    }
    const targetCenterX = rect.left + rect.width / 2;
    cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, Math.round(targetCenterX - cardWidth / 2)));
  }

  const NextIcon = ar ? ArrowLeft : ArrowRight;
  const PrevIcon = ar ? ArrowRight : ArrowLeft;

  return createPortal(
    <div
      className="menu-tour-root"
      dir={ar ? "rtl" : "ltr"}
      data-tour-theme={theme}
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-tour-title"
    >
      <div className="menu-tour-backdrop" onClick={() => finishTour(false)} aria-hidden="true" />
      {rect && (
        <div
          className="menu-tour-spotlight"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
          aria-hidden="true"
        />
      )}

      <div
        ref={cardRef}
        className="menu-tour-card"
        style={{
          top: `${cardTop}px`,
          left: `${cardLeft}px`,
          width: `${cardWidth}px`,
        }}
      >
        <div className="menu-tour-head">
          <span className="menu-tour-pill">
            <Sparkles aria-hidden="true" />
            <span>
              {ar
                ? `جولة سريعة · ${safeIndex + 1} من ${activeSteps.length}`
                : `Quick tour · ${safeIndex + 1} of ${activeSteps.length}`}
            </span>
          </span>
          <button
            type="button"
            className="menu-tour-close"
            onClick={() => finishTour(false)}
            aria-label={ar ? "تخطي الجولة" : "Skip tour"}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <h3 id="menu-tour-title">{ar ? currentStep.title.ar : currentStep.title.en}</h3>
        <p>{ar ? currentStep.body.ar : currentStep.body.en}</p>

        <div className="menu-tour-dots" aria-hidden="true">
          {activeSteps.map((step, idx) => (
            <span key={step.id} className={idx === safeIndex ? "is-active" : idx < safeIndex ? "is-done" : ""} />
          ))}
        </div>

        <div className="menu-tour-actions">
          <button type="button" className="menu-tour-skip" onClick={() => finishTour(false)}>
            {ar ? "تخطي" : "Skip"}
          </button>
          <div className="menu-tour-nav">
            {!isFirst && (
              <button
                type="button"
                className="menu-tour-prev"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <PrevIcon aria-hidden="true" />
                <span>{ar ? "السابق" : "Back"}</span>
              </button>
            )}
            <button
              type="button"
              className="menu-tour-next"
              onClick={() => {
                if (isLast) finishTour(true);
                else setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
              }}
            >
              <span>{isLast ? (ar ? "فهمت، ابدأ" : "Got it!") : (ar ? "التالي" : "Next")}</span>
              {isLast ? <Check aria-hidden="true" /> : <NextIcon aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
