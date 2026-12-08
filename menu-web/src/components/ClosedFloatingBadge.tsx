import { useEffect, useRef, useState } from "react";
import { LuChevronDown as ChevronDown, LuClock as Clock, LuX as X } from "react-icons/lu";
import type { Language } from "../types";
import type { getClosedCopy } from "../workingHours";

type Props = {
  closedCopy: ReturnType<typeof getClosedCopy>;
  language: Language;
};

/** Sticky nav status pill (centered on desktop, slim docked bar on mobile) that reveals delivery-hours details on tap. */
export function ClosedFloatingBadge({ closedCopy, language }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ar = language === "ar";
  const pillLabel = ar ? "التوصيل متوقف حاليًا" : "Delivery paused";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`closed-floating${open ? " open" : ""}`} dir={ar ? "rtl" : "ltr"}>
      <button
        type="button"
        className={`closed-nav-pill${open ? " active" : ""}`}
        aria-expanded={open}
        aria-controls="closed-hours-popover"
        aria-label={ar ? `${pillLabel} — اضغط لعرض مواعيد التوصيل والطلب أونلاين` : `${pillLabel} — tap to view online delivery hours`}
        title={ar ? "خدمة التوصيل متوقفة حاليًا — اضغط للتفاصيل" : "Online delivery paused — tap for hours"}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="closed-nav-dot" aria-hidden="true" />
        <span className="closed-nav-label">{pillLabel}</span>
        <span className="closed-nav-hint">{ar ? "المواعيد" : "Hours"}</span>
        <ChevronDown className="closed-nav-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          id="closed-hours-popover"
          className="closed-floating-popover"
          role="dialog"
          aria-label={closedCopy.headline}
        >
          <div className="closed-popover-head">
            <span className="closed-popover-badge">{closedCopy.badge}</span>
            <button
              type="button"
              className="closed-popover-close"
              onClick={() => setOpen(false)}
              aria-label={ar ? "إغلاق التنبيه" : "Close notice"}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <h3>{closedCopy.headline}</h3>
          <p>{closedCopy.body}</p>
          <div className="closed-popover-meta">
            <span><Clock aria-hidden="true" /> {closedCopy.hoursLabel}</span>
            <span className="closed-popover-next">{closedCopy.nextOpenText}</span>
          </div>
        </div>
      )}
    </div>
  );
}
