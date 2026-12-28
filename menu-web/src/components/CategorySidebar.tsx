import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import {
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuLayoutGrid as LayoutGrid,
  LuSparkles as Sparkles,
  LuX as X,
} from "react-icons/lu";
import { getCopy } from "../copy";
import { ALL_CATEGORY_ID } from "../productSearch";
import type { Category, Language, Translate } from "../types";
import { SmartImage } from "./SmartImage";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { lockPageScroll } from "../scrollLock";

export type CategoryGroupMeta = {
  category: Category;
  subcategories: Array<{ category: Category; count: number }>;
  count: number;
  thumbnail?: string;
};

type Props = {
  groups: CategoryGroupMeta[];
  totalProducts: number;
  selectedId: string;
  activeSubcategoryId?: string;
  showImages?: boolean;
  language: Language;
  t: Translate;
  onSelect: (categoryId: string, subcategoryId?: string) => void;
};

export function CategorySidebar({
  groups,
  totalProducts,
  selectedId,
  showImages = true,
  language,
  t,
  onSelect,
}: Props) {
  const ar = language === "ar";
  const Arrow = ar ? ChevronLeft : ChevronRight;
  const listRef = useRef<HTMLDivElement>(null);
  const activeButtonRef = useRef<HTMLButtonElement>(null);
  const previousSelectedIdRef = useRef<string>(selectedId);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useFocusTrap(explorerOpen, sheetRef);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    deltaY: number;
  }>({ active: false, pointerId: null, startY: 0, startTime: 0, deltaY: 0 });
  const dragTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedId || previousSelectedIdRef.current === selectedId) {
      previousSelectedIdRef.current = selectedId;
      return;
    }
    previousSelectedIdRef.current = selectedId;

    const list = listRef.current;
    const button = activeButtonRef.current;
    if (!list || !button) return;

    const isHorizontal =
      typeof window !== "undefined" &&
      window.getComputedStyle(list).flexDirection === "row";

    if (isHorizontal && list.scrollWidth > list.clientWidth) {
      const listRect = list.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      const delta =
        buttonRect.left - listRect.left - (listRect.width - buttonRect.width) / 2;
      list.scrollTo({
        left: list.scrollLeft + delta,
        behavior: "smooth",
      });
    } else if (!isHorizontal && list.scrollHeight > list.clientHeight) {
      const listRect = list.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      if (buttonRect.top < listRect.top) {
        list.scrollTo({
          top: list.scrollTop - (listRect.top - buttonRect.top) - 6,
          behavior: "smooth",
        });
      } else if (buttonRect.bottom > listRect.bottom) {
        list.scrollTo({
          top: list.scrollTop + (buttonRect.bottom - listRect.bottom) + 6,
          behavior: "smooth",
        });
      }
    }
  }, [selectedId]);

  const closeExplorer = (afterClose?: () => void) => {
    if (isDismissing || isClosing) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof window === "undefined") {
      setExplorerOpen(false);
      afterClose?.();
      return;
    }
    setIsClosing(true);
    if (dragTimerRef.current !== null) {
      window.clearTimeout(dragTimerRef.current);
    }
    dragTimerRef.current = window.setTimeout(() => {
      dragTimerRef.current = null;
      setExplorerOpen(false);
      setIsClosing(false);
      afterClose?.();
    }, 200);
  };

  useEffect(() => {
    if (!explorerOpen) {
      setIsDragging(false);
      setHasDragged(false);
      setIsDismissing(false);
      setIsClosing(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeExplorer();
    };
    const unlockScroll = lockPageScroll();
    window.addEventListener("keydown", onKeyDown);
    return () => {
      unlockScroll();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [explorerOpen]);

  useEffect(() => {
    return () => {
      if (dragTimerRef.current !== null) {
        window.clearTimeout(dragTimerRef.current);
      }
    };
  }, []);

  const handleDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    if (dragTimerRef.current !== null) {
      window.clearTimeout(dragTimerRef.current);
      dragTimerRef.current = null;
    }
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* Ignore pointer capture errors on synthetic events. */
    }
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: performance.now(),
      deltaY: 0,
    };
    setIsDragging(true);
    setHasDragged(true);
    if (sheetRef.current) {
      sheetRef.current.style.transition = "none";
      sheetRef.current.style.transform = "translateY(0px)";
    }
    if (overlayRef.current) {
      overlayRef.current.style.transition = "none";
    }
  };

  const handleDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    const deltaY = Math.max(0, event.clientY - drag.startY);
    drag.deltaY = deltaY;
    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.transform = `translateY(${deltaY}px)`;
    }
    const overlay = overlayRef.current;
    if (overlay) {
      const sheetHeight = sheet?.offsetHeight || 420;
      const progress = Math.min(1, deltaY / sheetHeight);
      overlay.style.opacity = String(Math.max(0.2, 1 - progress * 0.75));
    }
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* Ignore release errors. */
    }
    drag.active = false;
    drag.pointerId = null;

    const sheet = sheetRef.current;
    const overlay = overlayRef.current;
    const sheetHeight = sheet?.offsetHeight || 420;
    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = drag.deltaY / elapsed;
    const closeThreshold = Math.min(110, sheetHeight * 0.22);
    const shouldClose =
      !cancelled &&
      (drag.deltaY >= closeThreshold || (drag.deltaY >= 40 && velocity >= 0.4));

    setIsDragging(false);

    if (shouldClose) {
      setIsDismissing(true);
      if (sheet) {
        sheet.style.transition = "transform 220ms cubic-bezier(0.32, 0.72, 0, 1)";
        sheet.style.transform = "translateY(100%)";
      }
      if (overlay) {
        overlay.style.transition = "opacity 200ms ease";
        overlay.style.opacity = "0";
      }
      dragTimerRef.current = window.setTimeout(() => {
        dragTimerRef.current = null;
        setExplorerOpen(false);
      }, 210);
      return;
    }

    if (sheet) {
      sheet.style.transition = "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)";
      sheet.style.transform = "translateY(0px)";
    }
    if (overlay) {
      overlay.style.transition = "opacity 240ms ease";
      overlay.style.opacity = "";
    }
    dragTimerRef.current = window.setTimeout(() => {
      dragTimerRef.current = null;
      if (sheetRef.current) {
        sheetRef.current.style.transition = "";
        sheetRef.current.style.transform = "";
      }
      if (overlayRef.current) {
        overlayRef.current.style.transition = "";
      }
    }, 250);
  };

  const showAllOption = groups.length > 1;
  const formatCount = (count: number) =>
    ar
      ? count === 1
        ? "صنف واحد"
        : count === 2
          ? "صنفان"
          : count <= 10
            ? `${count} أصناف`
            : `${count} صنف`
      : count === 1
        ? "1 item"
        : `${count} items`;

  const chooseFromExplorer = (categoryId: string, subcategoryId?: string) => {
    closeExplorer(() => onSelect(categoryId, subcategoryId));
  };

  const explorerSheet = explorerOpen ? (
    <div
      ref={overlayRef}
      className={`category-explorer-overlay${isDragging ? " is-dragging" : ""}${hasDragged ? " has-dragged" : ""}${isDismissing ? " is-dismissing" : ""}${isClosing ? " is-closing" : ""}`}
      dir={ar ? "rtl" : "ltr"}
      onMouseDown={() => !isDismissing && !isClosing && closeExplorer()}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className={`category-explorer-sheet${isDragging ? " is-dragging" : ""}${hasDragged ? " has-dragged" : ""}${isDismissing ? " is-dismissing" : ""}${isClosing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-explorer-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div
          className={`category-explorer-handle${isDragging ? " is-dragging" : ""}`}
          aria-label={ar ? "اسحب لأسفل لإغلاق الأقسام" : "Drag down to close"}
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={(event) => finishDrag(event, false)}
          onPointerCancel={(event) => finishDrag(event, true)}
        >
          <span aria-hidden="true" />
        </div>
        <div className="category-explorer-head">
          <div>
            <span className="category-explorer-eyebrow">
              {ar ? "تصفح سريع" : "Quick browse"}
            </span>
            <h2 id="category-explorer-title">
              {ar ? "أقسام المنيو" : "Explore Menu"}
            </h2>
          </div>
          <button
            type="button"
            className="category-explorer-close"
            onClick={() => closeExplorer()}
            aria-label={ar ? "إغلاق" : "Close"}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="category-explorer-body">
          {showAllOption && (
            <button
              type="button"
              className={`category-explorer-all${selectedId === ALL_CATEGORY_ID ? " is-active" : ""}`}
              onClick={() => chooseFromExplorer(ALL_CATEGORY_ID)}
            >
              <span className="category-explorer-all-icon" aria-hidden="true">
                <Sparkles />
              </span>
              <span className="category-explorer-all-copy">
                <strong>{ar ? "كل الأصناف — جولة المنيو" : "All Menu — Full Showcase"}</strong>
                <small>{formatCount(totalProducts)}</small>
              </span>
              {selectedId === ALL_CATEGORY_ID ? (
                <span className="category-explorer-check" aria-hidden="true"><Check /></span>
              ) : (
                <Arrow aria-hidden="true" />
              )}
            </button>
          )}

          <div className="category-explorer-grid">
            {groups.map((group) => {
              const isParentActive = selectedId === group.category._id;
              return (
                <button
                  key={group.category._id}
                  type="button"
                  className={`category-explorer-card${isParentActive ? " is-active" : ""}`}
                  aria-pressed={isParentActive}
                  onClick={() => chooseFromExplorer(group.category._id)}
                >
                  <span className="category-explorer-card-main">
                    <span className="category-explorer-thumb" aria-hidden="true">
                      {showImages && group.thumbnail ? (
                        <SmartImage src={group.thumbnail} alt="" width={48} height={48} loading="lazy" decoding="async" fallback={<Sparkles />} />
                      ) : (
                        <Sparkles />
                      )}
                    </span>
                    <span className="category-explorer-card-info">
                      <strong>{t(group.category.name)}</strong>
                      <small>{formatCount(group.count)}</small>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <aside className="category-sidebar" aria-label={getCopy(language).categories}>
      <p className="sidebar-label">{getCopy(language).categories}</p>
      <div className="category-bar-shell">
        <button
          type="button"
          className="category-explorer-trigger"
          aria-haspopup="dialog"
          aria-expanded={explorerOpen}
          aria-label={ar ? "عرض جميع الأقسام والفروع" : "Browse all menu categories"}
          onClick={() => setExplorerOpen(true)}
        >
          <LayoutGrid aria-hidden="true" />
          <span>{ar ? "الأقسام" : "Menu"}</span>
          <ChevronDown className="category-explorer-caret" aria-hidden="true" />
        </button>
        <span className="category-bar-divider" aria-hidden="true" />

        <div className="category-list" ref={listRef}>
          {showAllOption && (
            <button
              type="button"
              ref={selectedId === ALL_CATEGORY_ID ? activeButtonRef : undefined}
              className={`category-all-btn${selectedId === ALL_CATEGORY_ID ? " active" : ""}`}
              aria-pressed={selectedId === ALL_CATEGORY_ID}
              onClick={() => onSelect(ALL_CATEGORY_ID)}
            >
              <span className="category-btn-label">
                <Sparkles className="category-all-icon" aria-hidden="true" />
                <span>{ar ? "كل الأصناف" : "All"}</span>
              </span>
              <span className="category-btn-meta">
                <small>{totalProducts}</small>
                <Arrow aria-hidden="true" />
              </span>
            </button>
          )}
          {groups.map((group) => {
            const active = group.category._id === selectedId;
            return (
              <button
                type="button"
                key={group.category._id}
                ref={active ? activeButtonRef : undefined}
                className={active ? "active" : ""}
                aria-pressed={active}
                onClick={() => onSelect(group.category._id)}
              >
                <span className="category-btn-label">{t(group.category.name)}</span>
                <span className="category-btn-meta">
                  <small>{group.count}</small>
                  <Arrow aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {explorerSheet &&
        (typeof document !== "undefined" ? createPortal(explorerSheet, document.body) : explorerSheet)}
    </aside>
  );
}
