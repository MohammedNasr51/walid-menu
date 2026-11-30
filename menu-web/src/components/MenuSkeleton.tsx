import type { Language, Theme } from "../types";

export function MenuSkeleton({ theme = "light", language = "ar" }: { theme?: Theme; language?: Language }) {
  const ar = language === "ar";
  return (
    <div
      className="menu-skeleton-page"
      dir={ar ? "rtl" : "ltr"}
      data-theme={theme}
      role="status"
      aria-busy="true"
      aria-label={ar ? "جارٍ تحميل المنيو..." : "Loading menu..."}
    >
      <header className="skeleton-header" aria-hidden="true">
        <div className="skeleton-topbar">
          <div className="skeleton skeleton-avatar" />
          <div className="skeleton-brand-lines">
            <div className="skeleton skeleton-line skeleton-line-md" />
            <div className="skeleton skeleton-line skeleton-line-sm" />
          </div>
          <div className="skeleton-header-actions">
            <div className="skeleton skeleton-circle-btn" />
            <div className="skeleton skeleton-pill-btn" />
          </div>
        </div>

        <div className="shell">
          <div className="skeleton-hero">
            <div className="skeleton-hero-copy">
              <div className="skeleton skeleton-line skeleton-line-sm" />
              <div className="skeleton skeleton-line skeleton-line-hero" />
              <div className="skeleton skeleton-line skeleton-line-lg" />
            </div>
            <div className="skeleton skeleton-hero-mark" />
          </div>
        </div>
      </header>

      <main className="shell skeleton-main" aria-hidden="true">
        <div className="skeleton-offer-banner">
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
            <div className="skeleton skeleton-line skeleton-line-xs skeleton-sidebar-label" />
            <div className="skeleton-category-list">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <div className="skeleton skeleton-category-item" key={item} />
              ))}
            </div>
          </aside>

          <section className="skeleton-content">
            <div className="skeleton-heading">
              <div className="skeleton-heading-lines">
                <div className="skeleton skeleton-line skeleton-line-sm" />
                <div className="skeleton skeleton-line skeleton-line-title" />
              </div>
              <div className="skeleton skeleton-count" />
            </div>

            <div className="skeleton skeleton-search" />

            <div className="skeleton-product-grid">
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
    </div>
  );
}
