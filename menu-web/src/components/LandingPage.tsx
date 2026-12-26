import { Suspense, lazy, useMemo } from "react";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuSparkles as Sparkles,
  LuUtensilsCrossed as UtensilsCrossed,
} from "react-icons/lu";
import type { CategoryGroupMeta } from "./CategorySidebar";
import { Locations } from "./Locations";
import { ProductCard } from "./ProductCard";
import { ScrollReveal } from "./ScrollReveal";
import { SmartImage } from "./SmartImage";
import type { Category, Language, MenuData, Offer, Product, Translate } from "../types";
import { getCategorySlug } from "../utils";

const FeedbackSection = lazy(() => import("./FeedbackSection").then((m) => ({ default: m.FeedbackSection })));
const OffersBanner = lazy(() => import("./OffersBanner").then((m) => ({ default: m.OffersBanner })));

type Props = {
  data: MenuData;
  categoryGroups: CategoryGroupMeta[];
  categoriesById: Map<string, Category>;
  language: Language;
  t: Translate;
  menuHref: string;
  showSmartBadges: boolean;
  favoriteSet: Set<string>;
  offerCartQtyById: Map<string, number>;
  offerError: string;
  onOffersReady: () => void;
  onChooseOffer: (offer: Offer) => void;
  onChangeOfferQty: (offer: Offer, nextQty: number) => void;
  onGoMenu: (categoryId?: string, subcategoryId?: string) => void;
  onToggleFavorite: (productId: string) => void;
  onProductIntent?: () => void;
  onOpenProduct: (product: Product) => void;
};

export function LandingPage({
  data,
  categoryGroups,
  categoriesById,
  language,
  t,
  menuHref,
  showSmartBadges,
  favoriteSet,
  offerCartQtyById,
  offerError,
  onOffersReady,
  onChooseOffer,
  onChangeOfferQty,
  onGoMenu,
  onToggleFavorite,
  onProductIntent,
  onOpenProduct,
}: Props) {
  const ar = language === "ar";
  const ExploreArrow = ar ? ArrowLeft : ArrowRight;
  const landing = data.branding.landing;
  const showOffers = landing?.showOffers !== false;
  const showCategories = landing?.showCategories !== false;
  const showPicks = landing?.showPicks !== false;
  const showLocations = landing?.showLocations !== false;
  const showReviews = landing?.showReviews !== false;
  const picksEyebrowText =
    (ar ? landing?.picksEyebrow?.ar?.trim() : landing?.picksEyebrow?.en?.trim()) ||
    (ar ? "الأكثر تميزًا وطلبًا" : "Handpicked favorites");
  const picksTitleText =
    (ar ? landing?.picksTitle?.ar?.trim() : landing?.picksTitle?.en?.trim()) ||
    (ar ? "مختاراتنا لك" : "Signature Picks");

  const featuredCategories = useMemo(() => {
    const manualIds = landing?.pickCategoryIds?.filter(Boolean) ?? [];
    if (manualIds.length > 0) {
      const byId = new Map(categoryGroups.map((g) => [g.category._id, g]));
      const chosen = manualIds
        .map((id) => byId.get(id))
        .filter((g): g is CategoryGroupMeta => Boolean(g));
      if (chosen.length > 0) return chosen.slice(0, 6);
    }
    return categoryGroups.slice(0, 6);
  }, [categoryGroups, landing?.pickCategoryIds]);

  const signaturePicks = useMemo(() => {
    const manualIds = landing?.pickProductIds?.filter(Boolean) ?? [];
    if (manualIds.length > 0) {
      const byId = new Map(data.products.map((p) => [p._id, p]));
      const chosen = manualIds
        .map((id) => byId.get(id))
        .filter((p): p is Product => Boolean(p && p.available));
      if (chosen.length > 0) return chosen;
    }
    const ranked = [...data.products]
      .filter((p) => p.available)
      .sort((a, b) => {
        const score = (item: Product) =>
          (item.featured ? 40 : 0) +
          (item.smartBadges?.includes("most_ordered") ? 25 : 0) +
          (item.smartBadges?.includes("most_viewed") ? 12 : 0) +
          (item.discount && item.discount.type !== "none" && item.discount.value > 0 ? 10 : 0) +
          (item.image ? 4 : 0);
        return score(b) - score(a);
      });
    return ranked.slice(0, 6);
  }, [data.products, landing?.pickProductIds]);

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

  const handleMenuLink = (
    event: React.MouseEvent<HTMLAnchorElement>,
    categoryId?: string,
    subcategoryId?: string,
  ) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    onGoMenu(categoryId, subcategoryId);
  };

  return (
    <div className="landing-page">
      {showOffers && (data.offers?.length ?? 0) > 0 && (
        <Suspense fallback={<div className="offers-banner-placeholder skeleton" aria-hidden="true" />}>
          <ScrollReveal variant="scale" className="offers-reveal">
            <OffersBanner
              offers={data.offers ?? []}
              language={language}
              t={t}
              onChoose={onChooseOffer}
              offerQuantities={offerCartQtyById}
              onChangeQty={onChangeOfferQty}
              onReady={onOffersReady}
              error={offerError}
            />
          </ScrollReveal>
        </Suspense>
      )}

      {showCategories && featuredCategories.length > 0 && (
        <section className="landing-section" aria-labelledby="landing-categories-title">
          <div className="landing-section-head">
            <div>
              <span>{ar ? "تصفح حسب القسم" : "Browse by category"}</span>
              <h2 id="landing-categories-title">{ar ? "أقسام المنيو" : "Our Menu Categories"}</h2>
            </div>
            <a
              href={menuHref}
              className="landing-section-link"
              onClick={(event) => handleMenuLink(event)}
            >
              <span>{ar ? "المنيو الكامل" : "Full menu"}</span>
              <ExploreArrow aria-hidden="true" />
            </a>
          </div>
          <div className="landing-category-grid">
            {featuredCategories.map((group) => {
              const catHref = `${menuHref}?cat=${encodeURIComponent(getCategorySlug(group.category, data.categories))}`;
              return (
                <a
                  key={group.category._id}
                  href={catHref}
                  className="landing-category-card"
                  onClick={(event) => handleMenuLink(event, group.category._id)}
                >
                  <span className="landing-category-thumb" aria-hidden="true">
                    {data.branding.showProductImages && group.thumbnail ? (
                      <SmartImage
                        src={group.thumbnail}
                        alt=""
                        width={72}
                        height={72}
                        loading="lazy"
                        decoding="async"
                        fallback={<Sparkles aria-hidden="true" />}
                      />
                    ) : (
                      <Sparkles aria-hidden="true" />
                    )}
                  </span>
                  <span className="landing-category-copy">
                    <strong>{t(group.category.name)}</strong>
                    <small>{formatCount(group.count)}</small>
                  </span>
                  <ExploreArrow className="landing-category-arrow" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </section>
      )}

      {showPicks && signaturePicks.length > 0 && (
        <section className="landing-section" aria-labelledby="landing-picks-title">
          <div className="landing-section-head">
            <div>
              <span>{picksEyebrowText}</span>
              <h2 id="landing-picks-title">{picksTitleText}</h2>
            </div>
            <a
              href={menuHref}
              className="landing-section-link"
              onClick={(event) => handleMenuLink(event)}
            >
              <span>{ar ? `عرض كل الأصناف (${data.products.length})` : `See all ${data.products.length} items`}</span>
              <ExploreArrow aria-hidden="true" />
            </a>
          </div>
          <div className="product-grid">
            {signaturePicks.map((product, index) => (
              <ProductCard
                key={product._id}
                product={product}
                index={index}
                language={language}
                t={t}
                categoryName={categoriesById.get(product.categoryId)?.name}
                showImage={data.branding.showProductImages}
                showSmartBadges={showSmartBadges}
                isFavorite={favoriteSet.has(product._id)}
                onToggleFavorite={onToggleFavorite}
                onIntent={onProductIntent}
                onOpen={onOpenProduct}
              />
            ))}
          </div>
          <div className="landing-menu-cta-wrap">
            <a
              href={menuHref}
              className="landing-menu-cta"
              onClick={(event) => handleMenuLink(event)}
            >
              <UtensilsCrossed aria-hidden="true" />
              <span>{ar ? "تصفح المنيو الكامل واطلب الآن" : "Browse Full Menu & Order Now"}</span>
              <ExploreArrow aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

      {showLocations && (
        <ScrollReveal variant="up">
          <Locations locations={data.locations} language={language} t={t} />
        </ScrollReveal>
      )}

      {showReviews && (
        <Suspense fallback={null}>
          <ScrollReveal variant="up" delay={60}>
            <FeedbackSection language={language} reviews={data.publicReviews ?? []} />
          </ScrollReveal>
        </Suspense>
      )}
    </div>
  );
}
