import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MenuSkeleton } from "./MenuSkeleton";
import { ProductSkeleton } from "./ProductSkeleton";

describe("MenuSkeleton", () => {
  it("renders landing skeleton with hero CTA, visual categories and signature picks on routeView='landing'", () => {
    const html = renderToStaticMarkup(<MenuSkeleton routeView="landing" language="ar" />);
    expect(html).toContain("hero-band");
    expect(html).toContain("hero-cta-primary");
    expect(html).toContain("landing-category-grid");
    expect(html).toContain("skeleton-card-view-btn");
    expect(html).not.toContain("skeleton-cat-sidebar");
  });

  it("renders dedicated menu skeleton without hero and with top search + filter command bar on routeView='menu'", () => {
    const html = renderToStaticMarkup(<MenuSkeleton routeView="menu" language="ar" />);
    expect(html).not.toContain("hero-band");
    expect(html).toContain("skeleton-cat-sidebar");
    expect(html).toContain("menu-command-bar");
    expect(html).toContain("menu-filter-trigger");
    expect(html).toContain("skeleton-card-view-btn");
  });
});

describe("ProductSkeleton", () => {
  it("renders desktop full product page skeleton with 4 related product cards when asPage=true", () => {
    const html = renderToStaticMarkup(<ProductSkeleton asPage language="ar" onClose={() => {}} />);
    expect(html).toContain("product-skeleton-page");
    expect(html).toContain("product-page-card");
    expect(html).toContain("skeleton-related-grid");
    expect(html.match(/class="skeleton-card"/g)).toHaveLength(4);
  });

  it("renders mobile bottom-sheet modal skeleton with drag handle and 3 related rail cards when asPage=false", () => {
    const html = renderToStaticMarkup(<ProductSkeleton asPage={false} language="en" onClose={() => {}} />);
    expect(html).toContain("product-skeleton-modal");
    expect(html).toContain("modal-drag-handle");
    expect(html.match(/skeleton-related-mini/g)).toHaveLength(3);
  });
});
