import { useEffect, useRef, useState } from "react";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuChevronDown as ChevronDown,
  LuGlobe as Globe2,
  LuHouse as House,
  LuMoon as Moon,
  LuSun as Sun,
  LuUtensilsCrossed as UtensilsCrossed,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, MenuData, Theme, Translate } from "../types";
import type { getClosedCopy, getOpenCopy } from "../workingHours";
import { ClosedFloatingBadge } from "./ClosedFloatingBadge";

type Props = {
  branding: MenuData["branding"];
  language: Language;
  t: Translate;
  onToggleLanguage: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  closedCopy?: ReturnType<typeof getClosedCopy> | null;
  openCopy?: ReturnType<typeof getOpenCopy> | null;
  showHero?: boolean;
  activeView?: "landing" | "menu" | "product" | "cart";
  landingHref?: string;
  menuHref?: string;
  onGoLanding?: () => void;
  onGoMenu?: () => void;
  onBrandClick?: () => void;
};

export function Header({
  branding,
  language,
  t,
  onToggleLanguage,
  theme,
  onToggleTheme,
  closedCopy,
  openCopy,
  showHero = true,
  activeView = "landing",
  landingHref = "/",
  menuHref = "/menu",
  onGoLanding,
  onGoMenu,
  onBrandClick,
}: Props) {
  const headerRef = useRef<HTMLElement>(null);
  const [mobileExtrasOpen, setMobileExtrasOpen] = useState(false);
  const text = getCopy(language);
  const ar = language === "ar";
  const hasStatusPill = Boolean(closedCopy || openCopy);
  const hasPrimaryNav = Boolean(onGoLanding && onGoMenu);
  const isMenuCompact = (activeView === "menu" || activeView === "product") && (hasPrimaryNav || hasStatusPill);
  const navLogo = branding.logo?.trim() || "/logo.png";
  const heroEyebrow = t(branding.hero?.eyebrow) || text.eyebrow;
  const heroTitle = t(branding.hero?.title) || text.heroTitle;
  const heroDescription = t(branding.hero?.description) || text.heroText;
  const heroLogo = branding.hero?.logo?.trim() || navLogo;
  const HeroArrow = ar ? ArrowLeft : ArrowRight;

  // Keep --nav-h pixel-accurate across all breakpoints & status bar states so sticky elements never overlap
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === "undefined") return;
    const syncHeight = () => {
      const h = Math.ceil(el.offsetHeight || el.getBoundingClientRect().height);
      if (h > 0) {
        const px = `${h}px`;
        document.documentElement.style.setProperty("--nav-h", px);
        el.closest<HTMLElement>(".menu-app")?.style.setProperty("--nav-h", px);
      }
    };
    syncHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasStatusPill, hasPrimaryNav, language, isMenuCompact, mobileExtrasOpen]);

  useEffect(() => {
    setMobileExtrasOpen(false);
  }, [activeView]);

  useEffect(() => {
    if (!mobileExtrasOpen) return;
    const onOutsideClick = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMobileExtrasOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileExtrasOpen(false);
    };
    document.addEventListener("click", onOutsideClick, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onOutsideClick, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileExtrasOpen]);

  // On mobile (<= 720px), hide the main navbar when scrolling down so the sticky category bar docks at top: 0,
  // and smoothly reveal it again when scrolling back up.
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const appEl = el.closest<HTMLElement>(".menu-app");
    if (!appEl) return;

    const mobileQuery = window.matchMedia("(max-width: 720px)");
    type MobileHeaderState = "shown" | "docking" | "hidden";
    let state: MobileHeaderState = "shown";
    let lastY = Math.max(0, window.scrollY);
    let anchorY = lastY;
    let lastDir: "up" | "down" | null = null;
    let fromTop = lastY <= 2;
    let rafId = 0;

    const applyShown = (y: number, headerH: number) => {
      state = "shown";
      appEl.style.removeProperty("--mobile-header-y");
      if (y <= 2) {
        appEl.removeAttribute("data-mobile-header");
        appEl.style.removeProperty("--mobile-cat-y");
      } else if (y >= headerH) {
        appEl.setAttribute("data-mobile-header", "revealed");
        appEl.style.setProperty("--mobile-cat-y", "var(--nav-h, 64px)");
      } else {
        appEl.setAttribute("data-mobile-header", "shown-pinning");
        appEl.style.setProperty("--mobile-cat-y", `${Math.round(y)}px`);
      }
    };

    const applyDocking = (y: number) => {
      state = "docking";
      appEl.setAttribute("data-mobile-header", "docking");
      appEl.style.setProperty("--mobile-header-y", `${-Math.round(y)}px`);
      appEl.style.setProperty("--mobile-cat-y", "0px");
    };

    const applyHidden = () => {
      state = "hidden";
      appEl.setAttribute("data-mobile-header", "hidden");
      appEl.style.removeProperty("--mobile-header-y");
      appEl.style.setProperty("--mobile-cat-y", "0px");
    };

    const reset = () => {
      lastY = Math.max(0, window.scrollY);
      anchorY = lastY;
      lastDir = null;
      fromTop = lastY <= 2;
      state = "shown";
      appEl.removeAttribute("data-mobile-header");
      appEl.style.removeProperty("--mobile-header-y");
      appEl.style.removeProperty("--mobile-cat-y");
    };

    const update = () => {
      rafId = 0;
      if (!mobileQuery.matches) {
        if (state !== "shown" || appEl.hasAttribute("data-mobile-header")) reset();
        return;
      }

      const headerH = Math.ceil(el.offsetHeight || el.getBoundingClientRect().height || 100);
      const y = Math.max(0, window.scrollY);

      // Pause header updates while a modal/cart drawer locks page scroll
      if (document.body.style.overflow === "hidden" || document.body.style.position === "fixed") {
        return;
      }

      if (el.querySelector(".closed-floating.open")) {
        applyShown(y, headerH);
        lastY = y;
        anchorY = y;
        return;
      }

      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      if (maxScroll < headerH + 24) {
        applyShown(y, headerH);
        lastY = y;
        anchorY = y;
        fromTop = y <= 2;
        return;
      }

      if (y <= 2) {
        applyShown(0, headerH);
        lastY = y;
        anchorY = y;
        lastDir = null;
        fromTop = true;
        return;
      }

      const delta = y - lastY;
      lastY = y;
      if (Math.abs(delta) < 0.5) return;

      const dir: "up" | "down" = delta > 0 ? "down" : "up";
      if (dir !== lastDir) {
        lastDir = dir;
        anchorY = y - delta;
      }
      const travel = Math.abs(y - anchorY);
      const nearBottom = maxScroll > 0 && y >= maxScroll - 4;

      if (fromTop && y < headerH) {
        applyDocking(y);
        return;
      }

      if (fromTop && y >= headerH && dir === "down") {
        fromTop = false;
        applyHidden();
        return;
      }

      if (dir === "down") {
        if (y >= headerH && travel >= 10 && state !== "hidden") {
          fromTop = false;
          applyHidden();
        } else if (state === "shown") {
          applyShown(y, headerH);
        }
      } else if (!nearBottom) {
        if (travel >= 12 && state !== "shown") {
          fromTop = false;
          applyShown(y, headerH);
        } else if (state === "shown") {
          applyShown(y, headerH);
        }
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(update);
    };

    const onFocusIn = () => {
      if (mobileQuery.matches && state !== "shown") {
        const headerH = Math.ceil(el.offsetHeight || el.getBoundingClientRect().height || 100);
        const y = Math.max(0, window.scrollY);
        fromTop = y <= 2;
        applyShown(y, headerH);
      }
    };

    const onMediaChange = () => {
      if (!mobileQuery.matches) reset();
    };

    reset();
    window.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("focusin", onFocusIn);
    mobileQuery.addEventListener?.("change", onMediaChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("focusin", onFocusIn);
      mobileQuery.removeEventListener?.("change", onMediaChange);
      appEl.removeAttribute("data-mobile-header");
      appEl.style.removeProperty("--mobile-header-y");
      appEl.style.removeProperty("--mobile-cat-y");
    };
  }, [activeView]);

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, handler?: () => void) => {
    if (!handler) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    setMobileExtrasOpen(false);
    handler();
  };

  return (
    <>
      <header
        ref={headerRef}
        className={`site-header${hasStatusPill ? " has-closed-status" : ""}${openCopy && !closedCopy ? " is-open-status" : ""}${hasPrimaryNav ? " has-primary-nav" : ""}${isMenuCompact ? " is-menu-compact" : ""}${mobileExtrasOpen ? " is-mobile-expanded" : ""}`}
      >
        <div className="topbar">
          {onBrandClick || onGoLanding ? (
            <a
              href={landingHref}
              className="brand-group brand-group-link"
              onClick={(event) => handleNavClick(event, onBrandClick ?? onGoLanding)}
            >
              <div className="brand-logo">
                <img src={navLogo} alt={t(branding.businessName)} width={54} height={54} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </a>
          ) : (
            <div className="brand-group">
              <div className="brand-logo">
                <img src={navLogo} alt={t(branding.businessName)} width={54} height={54} fetchPriority="high" decoding="async" />
              </div>
              <div className="brand-copy">
                <h1>{t(branding.businessName)}</h1>
                <p>{t(branding.slogan)}</p>
              </div>
            </div>
          )}

          {hasPrimaryNav && (
            <nav className="header-nav" aria-label={ar ? "التنقل الرئيسي" : "Main navigation"}>
              <a
                href={landingHref}
                className={activeView === "landing" ? "active" : ""}
                aria-current={activeView === "landing" ? "page" : undefined}
                onClick={(event) => handleNavClick(event, onGoLanding)}
              >
                <House aria-hidden="true" />
                <span>{ar ? "الرئيسية" : "Home"}</span>
              </a>
              <a
                href={menuHref}
                className={activeView === "menu" || activeView === "product" ? "active" : ""}
                aria-current={activeView === "menu" ? "page" : undefined}
                onClick={(event) => handleNavClick(event, onGoMenu)}
              >
                <UtensilsCrossed aria-hidden="true" />
                <span>{ar ? "المنيو" : "Menu"}</span>
              </a>
            </nav>
          )}

          <div className="header-end">
            {hasStatusPill && <ClosedFloatingBadge closedCopy={closedCopy} openCopy={openCopy} language={language} />}
            {hasStatusPill && <span className="header-end-divider" aria-hidden="true" />}

            <div className="header-actions">
              {isMenuCompact && (
                <button
                  type="button"
                  className={`header-expand-toggle${mobileExtrasOpen ? " is-open" : ""}${closedCopy ? " is-closed-dot" : openCopy ? " is-open-dot" : ""}`}
                  aria-expanded={mobileExtrasOpen}
                  aria-label={
                    mobileExtrasOpen
                      ? (ar ? "إخفاء التنقل ومواعيد التوصيل" : "Hide navigation and delivery hours")
                      : (ar ? "عرض التنقل ومواعيد التوصيل" : "Show navigation and delivery hours")
                  }
                  title={ar ? "التنقل ومواعيد التوصيل" : "Navigation & delivery hours"}
                  onClick={() => setMobileExtrasOpen((cur) => !cur)}
                >
                  {hasStatusPill && <span className="header-expand-dot" aria-hidden="true" />}
                  <ChevronDown className="header-expand-caret" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="icon-button"
                onClick={onToggleTheme}
                aria-label={theme === "dark" ? text.lightTheme : text.darkTheme}
                title={theme === "dark" ? text.lightTheme : text.darkTheme}
              >
                {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="language-button"
                onClick={onToggleLanguage}
                aria-label={ar ? "Switch language to English" : "التبديل إلى اللغة العربية"}
                title={ar ? "Switch to English" : "التبديل إلى العربية"}
              >
                <Globe2 aria-hidden="true" />
                <span>{ar ? "English" : "العربية"}</span>
              </button>
            </div>
          </div>
        </div>
      </header>
      {showHero && (
        <section className="hero-band">
          <div className="hero">
            <div className="hero-copy-col">
              <span className="eyebrow">{heroEyebrow}</span>
              <h2>{heroTitle}</h2>
              <p>{heroDescription}</p>
              {onGoMenu && (
                <div className="hero-actions">
                  <a
                    href={menuHref}
                    className="hero-cta-primary"
                    onClick={(event) => handleNavClick(event, onGoMenu)}
                  >
                    <UtensilsCrossed aria-hidden="true" />
                    <span>{ar ? "تصفح المنيو" : "Explore Menu"}</span>
                    <HeroArrow className="hero-cta-arrow" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
            <div className="hero-mark" aria-hidden="true">
              <img src={heroLogo} alt="" width={204} height={204} fetchPriority="high" decoding="async" />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
