import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuChevronDown as ChevronDown,
  LuGlobe as Globe2,
  LuGrip as Grip,
  LuHouse as House,
  LuLayoutGrid as LayoutGrid,
  LuList as ListIcon,
  LuMoon as Moon,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuSlidersHorizontal as SlidersHorizontal,
  LuSun as Sun,
  LuUtensilsCrossed as UtensilsCrossed,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, Theme } from "../types";
import { ProductSkeleton } from "./ProductSkeleton";

type Props = {
  theme?: Theme;
  language?: Language;
  viewMode?: "grid" | "list";
  routeView?: "landing" | "menu" | "product" | "cart";
  cartCount?: number;
  onToggleTheme?: () => void;
  onToggleLanguage?: () => void;
  onChangeViewMode?: (mode: "grid" | "list") => void;
  onGoLanding?: () => void;
  onGoMenu?: () => void;
  onOpenCart?: () => void;
};

export function MenuSkeleton({
  theme = "light",
  language = "ar",
  viewMode = "grid",
  routeView = "landing",
  cartCount = 0,
  onToggleTheme,
  onToggleLanguage,
  onChangeViewMode,
  onGoLanding,
  onGoMenu,
  onOpenCart,
}: Props) {
  const ar = language === "ar";
  const text = getCopy(language);
  const HeroArrow = ar ? ArrowLeft : ArrowRight;
  const isDesktop =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px)").matches
      : true;
  const isLanding = routeView === "landing";
  const isDesktopProduct = routeView === "product" && isDesktop;
  const isMobileProduct = routeView === "product" && !isDesktop;

  const productCardsSkeleton = (count: number) => (
    <div className={`skeleton-product-grid${viewMode === "list" && !isLanding ? " is-list" : ""}`} aria-hidden="true">
      {Array.from({ length: count }, (_, idx) => idx + 1).map((item) => (
        <article className="skeleton-card" key={item}>
          <div className="skeleton skeleton-card-art" />
          <div className="skeleton-card-body">
            <div className="skeleton skeleton-line skeleton-line-xs" />
            <div className="skeleton skeleton-line skeleton-line-md" />
            <div className="skeleton skeleton-line skeleton-line-full" />
            <div className="skeleton-card-foot">
              <div className="skeleton skeleton-line skeleton-line-price" />
              <div className="skeleton skeleton-card-view-btn" />
            </div>
          </div>
        </article>
      ))}
    </div>
  );

  return (
    <div
      className={`menu-app menu-skeleton-page layout-${viewMode}${isLanding ? " is-landing-view" : " is-menu-view"}`}
      dir={ar ? "rtl" : "ltr"}
      data-theme={theme}
      role="status"
      aria-busy="true"
      aria-label={ar ? "جارٍ تحميل المنيو…" : "Loading menu…"}
    >
      <header className={`site-header has-primary-nav has-closed-status${!isLanding ? " is-menu-compact" : ""}`}>
        <div className="topbar">
          <div className="brand-group">
            <div className="brand-logo">
              <img src="/logo.png" alt="" width={54} height={54} fetchPriority="high" decoding="async" />
            </div>
            <div className="skeleton-brand-lines" aria-hidden="true">
              <div className="skeleton skeleton-line skeleton-line-md" />
              <div className="skeleton skeleton-line skeleton-line-sm" />
            </div>
          </div>

          <nav className="header-nav" aria-label={ar ? "التنقل الرئيسي" : "Main navigation"}>
            <a
              href="/"
              className={isLanding ? "active" : ""}
              aria-current={isLanding ? "page" : undefined}
              onClick={(event) => {
                if (!onGoLanding) return;
                event.preventDefault();
                onGoLanding();
              }}
            >
              <House aria-hidden="true" />
              <span>{ar ? "الرئيسية" : "Home"}</span>
            </a>
            <a
              href="/menu"
              className={!isLanding ? "active" : ""}
              aria-current={routeView === "menu" ? "page" : undefined}
              onClick={(event) => {
                if (!onGoMenu) return;
                event.preventDefault();
                onGoMenu();
              }}
            >
              <UtensilsCrossed aria-hidden="true" />
              <span>{ar ? "المنيو" : "Menu"}</span>
            </a>
          </nav>

          <div className="header-end">
            <div className="closed-floating skeleton-closed-slot" aria-hidden="true">
              <div className="skeleton skeleton-status-pill" />
            </div>
            <span className="header-end-divider" aria-hidden="true" />
            <div className="header-actions">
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

      {isLanding && (
        <section className="hero-band">
          <div className="hero">
            <div className="hero-copy-col">
              <span className="eyebrow">{text.eyebrow}</span>
              <h2>{text.heroTitle}</h2>
              <p>{text.heroText}</p>
              <div className="hero-actions">
                <a
                  href="/menu"
                  className="hero-cta-primary"
                  onClick={(event) => {
                    if (!onGoMenu) return;
                    event.preventDefault();
                    onGoMenu();
                  }}
                >
                  <UtensilsCrossed aria-hidden="true" />
                  <span>{ar ? "تصفح المنيو" : "Explore Menu"}</span>
                  <HeroArrow className="hero-cta-arrow" aria-hidden="true" />
                </a>
              </div>
            </div>
            <div className="hero-mark" aria-hidden="true">
              <img src="/logo.png" alt="" width={204} height={204} fetchPriority="high" decoding="async" />
            </div>
          </div>
        </section>
      )}

      {isDesktopProduct ? (
        <main className="shell menu-subpage-shell">
          <ProductSkeleton asPage language={language} />
        </main>
      ) : isLanding ? (
        <main className="shell">
          <div className="landing-page skeleton-landing-page">
            <div className="skeleton-offer-banner" aria-hidden="true">
              <div className="skeleton-offer-copy">
                <div className="skeleton skeleton-pill" />
                <div className="skeleton skeleton-line skeleton-line-lg" />
                <div className="skeleton skeleton-line skeleton-line-md" />
                <div className="skeleton-offer-actions">
                  <div className="skeleton skeleton-line skeleton-line-price" />
                  <div className="skeleton skeleton-cta" />
                </div>
              </div>
              <div className="skeleton skeleton-offer-art" />
            </div>

            <section className="landing-section" aria-hidden="true">
              <div className="landing-section-head">
                <div className="skeleton-heading-lines">
                  <div className="skeleton skeleton-line skeleton-line-sm" />
                  <div className="skeleton skeleton-line skeleton-line-title" />
                </div>
                <div className="skeleton skeleton-pill" />
              </div>
              <div className="landing-category-grid">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div className="landing-category-card skeleton-cat-card" key={item}>
                    <div className="skeleton landing-category-thumb" />
                    <div className="landing-category-copy">
                      <div className="skeleton skeleton-line skeleton-line-md" />
                      <div className="skeleton skeleton-line skeleton-line-xs" />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="landing-section" aria-hidden="true">
              <div className="landing-section-head">
                <div className="skeleton-heading-lines">
                  <div className="skeleton skeleton-line skeleton-line-sm" />
                  <div className="skeleton skeleton-line skeleton-line-title" />
                </div>
                <div className="skeleton skeleton-pill" />
              </div>
              {productCardsSkeleton(6)}
              <div className="landing-menu-cta-wrap">
                <div className="skeleton skeleton-landing-cta" />
              </div>
            </section>
          </div>
        </main>
      ) : (
        <main className="shell">
          <div className="menu-layout menu-page-layout">
            <aside className="category-sidebar skeleton-cat-sidebar">
              <p className="sidebar-label">{text.categories}</p>
              <div className="category-bar-shell">
                <button
                  type="button"
                  className="category-explorer-trigger"
                  disabled
                  aria-hidden="true"
                >
                  <LayoutGrid aria-hidden="true" />
                  <span>{ar ? "الأقسام" : "Menu"}</span>
                  <ChevronDown className="category-explorer-caret" aria-hidden="true" />
                </button>
                <span className="category-bar-divider" aria-hidden="true" />
                <div className="category-list skeleton-category-list" aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((item) => (
                    <div className="skeleton skeleton-category-item" key={item} />
                  ))}
                </div>
              </div>
            </aside>

            <section className="menu-content">
              <div className="menu-command-bar">
                <div className="search-box skeleton-static-search">
                  <Search aria-hidden="true" />
                  <input disabled readOnly value="" placeholder={text.search} aria-label={text.search} />
                </div>
                <button
                  type="button"
                  className="menu-filter-trigger"
                  disabled
                  aria-hidden="true"
                >
                  <SlidersHorizontal aria-hidden="true" />
                  <span>{ar ? "فلترة" : "Filter"}</span>
                </button>
              </div>

              <div className="category-heading">
                <div className="skeleton-heading-lines" aria-hidden="true">
                  <div className="skeleton skeleton-line skeleton-line-sm" />
                  <div className="skeleton skeleton-line skeleton-line-title" />
                </div>
                <div className="category-heading-actions">
                  <div className="view-toggle" role="group" aria-label={ar ? "طريقة عرض المنتجات" : "Product view mode"}>
                    <button
                      type="button"
                      className={viewMode === "grid" ? "active" : ""}
                      aria-pressed={viewMode === "grid"}
                      aria-label={ar ? "عرض شبكي" : "Grid view"}
                      onClick={() => onChangeViewMode?.("grid")}
                    >
                      <Grip aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={viewMode === "list" ? "active" : ""}
                      aria-pressed={viewMode === "list"}
                      aria-label={ar ? "عرض قائمة" : "List view"}
                      onClick={() => onChangeViewMode?.("list")}
                    >
                      <ListIcon aria-hidden="true" />
                    </button>
                  </div>
                  <div className="skeleton skeleton-count" aria-hidden="true" />
                </div>
              </div>

              {productCardsSkeleton(6)}
            </section>
          </div>
        </main>
      )}

      {isMobileProduct && <ProductSkeleton asPage={false} language={language} />}

      {onOpenCart && !isMobileProduct && (
        <button
          type="button"
          className="cart-fab"
          onClick={onOpenCart}
          aria-label={ar ? `السلة: ${cartCount} أصناف` : `Cart: ${cartCount} items`}
        >
          <ShoppingBag aria-hidden="true" />
          <span>{cartCount}</span>
        </button>
      )}
    </div>
  );
}
