import { useEffect, useRef, useState } from "react";
import { LuCalendarDays as CalendarDays, LuChevronDown as ChevronDown, LuClock as Clock, LuX as X } from "react-icons/lu";
import type { Language } from "../types";
import type { getClosedCopy, getOpenCopy } from "../workingHours";

type Props = {
  closedCopy?: ReturnType<typeof getClosedCopy> | null;
  openCopy?: ReturnType<typeof getOpenCopy> | null;
  language: Language;
};

/** Sticky nav status pill (centered on desktop, slim docked bar on mobile) for both open and paused delivery hours. */
export function ClosedFloatingBadge({ closedCopy, openCopy, language }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ar = language === "ar";
  const isClosed = Boolean(closedCopy);
  const pillLabel = isClosed
    ? (ar ? "التوصيل متوقف حاليًا" : "Delivery paused")
    : (openCopy?.pillLabel ?? "");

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

  if (!closedCopy && !openCopy) return null;

  return (
    <div
      ref={rootRef}
      className={`closed-floating${isClosed ? " is-closed" : " is-open"}${open ? " open" : ""}`}
      dir={ar ? "rtl" : "ltr"}
    >
      <button
        type="button"
        className={`closed-nav-pill${isClosed ? "" : " is-open-pill"}${open ? " active" : ""}`}
        aria-expanded={open}
        aria-controls="delivery-hours-popover"
        aria-label={
          isClosed
            ? (ar ? `${pillLabel} — اضغط لعرض مواعيد التوصيل والطلب أونلاين` : `${pillLabel} — tap to view online delivery hours`)
            : (ar ? `${pillLabel} — اضغط لعرض جدول مواعيد التوصيل` : `${pillLabel} — tap to view delivery schedule`)
        }
        title={
          isClosed
            ? (ar ? "خدمة التوصيل متوقفة حاليًا — اضغط للتفاصيل" : "Online delivery paused — tap for hours")
            : (ar ? "خدمة التوصيل متاحة الآن — اضغط للمواعيد" : "Delivery open now — tap for hours")
        }
        onClick={() => setOpen((current) => !current)}
      >
        <span className={`closed-nav-dot${isClosed ? "" : " is-open-dot"}`} aria-hidden="true" />
        <span className="closed-nav-label">{pillLabel}</span>
        {isClosed && <span className="closed-nav-hint">{ar ? "المواعيد" : "Hours"}</span>}
        <ChevronDown className="closed-nav-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          id="delivery-hours-popover"
          className={`closed-floating-popover${isClosed ? "" : " is-open-popover"}`}
          role="dialog"
          aria-label={isClosed ? closedCopy!.headline : openCopy!.headline}
        >
          <div className="closed-popover-head">
            <span className={`closed-popover-badge${isClosed ? "" : " is-open-badge"}`}>
              {isClosed ? closedCopy!.badge : openCopy!.badge}
            </span>
            <button
              type="button"
              className="closed-popover-close"
              onClick={() => setOpen(false)}
              aria-label={ar ? "إغلاق التنبيه" : "Close notice"}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <h3>{isClosed ? closedCopy!.headline : openCopy!.headline}</h3>
          <p>{isClosed ? closedCopy!.body : openCopy!.body}</p>
          <div className="closed-popover-meta">
            <span><Clock aria-hidden="true" /> {isClosed ? closedCopy!.hoursLabel : openCopy!.hoursLabel}</span>
            {isClosed ? (
              <span className="closed-popover-next">{closedCopy!.nextOpenText}</span>
            ) : (
              <span><CalendarDays aria-hidden="true" /> {openCopy!.daysLabel}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
