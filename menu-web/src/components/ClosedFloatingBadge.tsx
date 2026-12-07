import { useEffect, useRef, useState } from "react";
import { LuClock as Clock, LuX as X } from "react-icons/lu";
import type { Language } from "../types";
import type { getClosedCopy } from "../workingHours";

type Props = {
  closedCopy: ReturnType<typeof getClosedCopy>;
  language: Language;
};

/** Floating hanging "Closed Now" shop sign that reveals working-hours details on tap. */
export function ClosedFloatingBadge({ closedCopy, language }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const ar = language === "ar";
  const signLabel = ar ? "مغلق الآن" : "CLOSED NOW";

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
    <div ref={rootRef} className="closed-floating" dir={ar ? "rtl" : "ltr"}>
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

      <button
        type="button"
        className={`closed-sign-btn${open ? " active" : ""}`}
        aria-expanded={open}
        aria-controls="closed-hours-popover"
        aria-label={ar ? `${signLabel} — اضغط لعرض مواعيد العمل` : `${signLabel} — tap to view working hours`}
        title={ar ? "مغلق الآن — اضغط للتفاصيل" : "Closed now — tap for hours"}
        onClick={() => setOpen((current) => !current)}
      >
        <svg className="closed-sign-svg" viewBox="0 0 112 88" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="closedSignPlaque" x1="10" y1="28" x2="102" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#186462" />
              <stop offset="100%" stopColor="#0f3635" />
            </linearGradient>
            <linearGradient id="closedSignGold" x1="10" y1="26" x2="102" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ecc38c" />
              <stop offset="100%" stopColor="#c4833b" />
            </linearGradient>
          </defs>
          <circle cx="56" cy="9" r="5" fill="#cd914d" stroke="#fff7eb" strokeWidth="2" />
          <path d="M56 12L26 30M56 12L86 30" stroke="#cd914d" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="6" y="28" width="100" height="54" rx="14" fill="url(#closedSignPlaque)" stroke="url(#closedSignGold)" strokeWidth="2.5" />
          <rect x="12" y="34" width="88" height="42" rx="9" stroke="#e9ba7f" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="56" cy="43" r="4.5" fill="#e2524c" />
          <circle cx="56" cy="43" r="7.5" fill="#e2524c" fillOpacity="0.25" />
        </svg>
        <span className="closed-sign-text">{signLabel}</span>
      </button>
    </div>
  );
}
