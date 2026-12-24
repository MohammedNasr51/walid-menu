import {
  LuGlobe as Globe2,
  LuGrip as Grip,
  LuHeart as Heart,
  LuList as ListIcon,
  LuMoon as Moon,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuSun as Sun,
} from "react-icons/lu";
import { getCopy } from "../copy";
import type { Language, Theme } from "../types";

type Props = {
  theme?: Theme;
  language?: Language;
  viewMode?: "grid" | "list";
  routeView?: "landing" | "menu" | "product" | "cart";
  cartCount?: number;
  onToggleTheme?: () => void;
  onToggleLanguage?: () => void;
  onChangeViewMode?: (mode: "grid" | "list") => void;
  onGoMenu?: () => void;
  onOpenCart?: () => void;
};

export function MenuSkeleton({
  theme = "light",
  language = "ar",
  viewMode = "grid",
  cartCount = 0,
  onToggleTheme,
  onToggleLanguage,
  onChangeViewMode,
  onOpenCart,
}: Props) {
  const ar = language === "ar";
  const text = getCopy(language);

  return (
    <div
      className={`menu-app menu-skeleton-page layout-${viewMode}`}
      dir={ar ? "rtl" : "ltr"}
      data-theme={theme}
      role="status"
      aria-busy="true"
      aria-label={ar ? "جارٍ تحميل المنيو…" : "Loading menu…"}
    >
      <header className="site-header">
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
      </header>

      <section className="hero-band">
            <div className="hero">
              <div>
                <span className="eyebrow">{text.eyebrow}</span>
                <h2>{text.heroTitle}</h2>
                <p>{text.heroText}</p>
              </div>
              <div className="hero-mark" aria-hidden="true">
                <img src="/logo.png" alt="" width={204} height={204} fetchPriority="high" decoding="async" />
              </div>
            </div>
          </section>

          <main className="shell skeleton-main">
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

            <div className="skeleton-layout">
              <aside className="skeleton-sidebar">
                <span className="sidebar-label">{text.categories}</span>
                <div className="skeleton-category-list" aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((item) => (
                    <div className="skeleton skeleton-category-item" key={item} />
                  ))}
                </div>
              </aside>

              <section className="skeleton-content">
                <div className="skeleton-heading">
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

                <div className="search-box skeleton-static-search">
                  <Search aria-hidden="true" />
                  <input disabled readOnly value="" placeholder={text.search} aria-label={text.search} />
                </div>

                <div className="menu-controls skeleton-static-controls" aria-hidden="true">
                  <div className="menu-filter-chips">
                    <span className="menu-filter-chip active">{ar ? "الكل" : "All"}</span>
                    <span className="menu-filter-chip menu-filter-chip-fav">
                      <Heart aria-hidden="true" />
                      <span>{ar ? "المفضلة" : "Favorites"}</span>
                    </span>
                    <span className="menu-filter-chip">{ar ? "متوفر الآن" : "Available"}</span>
                    <span className="menu-filter-chip">{ar ? "خصومات" : "On sale"}</span>
                    <span className="menu-filter-chip">{ar ? "مميز" : "Featured"}</span>
                  </div>
                </div>

                <div className={`skeleton-product-grid${viewMode === "list" ? " is-list" : ""}`} aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((item) => (
                    <article className="skeleton-card" key={item}>
                      <div className="skeleton skeleton-card-art" />
                      <div className="skeleton-card-body">
                        <div className="skeleton skeleton-line skeleton-line-xs" />
                        <div className="skeleton skeleton-line skeleton-line-md" />
                        <div className="skeleton skeleton-line skeleton-line-full" />
                        <div className="skeleton-card-foot">
                          <div className="skeleton skeleton-line skeleton-line-price" />
                          <div className="skeleton skeleton-card-circle" />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          </main>

          {onOpenCart && (
            <button
              type="button"
              className="cart-fab"
              onClick={onOpenCart}
              aria-label={ar ? `السلة: ${cartCount} أصناف` : `Cart: ${cartCount} items`}
            >
              <ShoppingBag />
              <span>{cartCount}</span>
            </button>
          )}
    </div>
  );
}
