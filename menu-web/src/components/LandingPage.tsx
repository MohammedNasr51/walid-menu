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
import type { Language, MenuData, Offer, Product, Translate } from "../types";
import { getCategorySlug } from "../utils";

const FeedbackSection = lazy(() => import("./FeedbackSection").then((m) => ({ default: m.FeedbackSection })));
const OffersBanner = lazy(() => import("./OffersBanner").then((m) => ({ default: m.OffersBanner })));

type Props = {
  data: MenuData;
  categoryGroups: CategoryGroupMeta[];
  language: Language;
  t: Translate;
  menuHref: string;
  showSmartBadges: boolean;
  favoriteSet: Set<string>;
  simpleCartQtyByProduct: Map<string, number>;
  offerCartQtyById: Map<string, number>;
  offerError: string;
  onOffersReady: () => void;
  onChooseOffer: (offer: Offer) => void;
  onChangeOfferQty: (offer: Offer, nextQty: number) => void;
  onGoMenu: (categoryId?: string, subcategoryId?: string) => void;
  onToggleFavorite: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onQuickChangeQty: (nextQty: number, product: Product) => void;
  onOpenProduct: (product: Product) => void;
};

export function LandingPage({
  data,
  categoryGroups,
  language,
  t,
  menuHref,
  showSmartBadges,
  favoriteSet,
  simpleCartQtyByProduct,
  offerCartQtyById,
  offerError,
  onOffersReady,
  onChooseOffer,
  onChangeOfferQty,
  onGoMenu,
  onToggleFavorite,
  onQuickAdd,
  onQuickChangeQty,
  onOpenProduct,
}: Props) {
  const ar = language === "ar";
  const ExploreArrow = ar ? ArrowLeft : ArrowRight;

  const categoriesById = useMemo(
    () => new Map(data.categories.map((cat) => [cat._id, cat])),
    [data.categories],
  );

  const signaturePicks = useMemo(() => {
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
  }, [data.products]);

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
      {(data.offers?.length ?? 0) > 0 && (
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

      {categoryGroups.length > 0 && (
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
            {categoryGroups.map((group) => {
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

      {signaturePicks.length > 0 && (
        <section className="landing-section" aria-labelledby="landing-picks-title">
          <div className="landing-section-head">
            <div>
              <span>{ar ? "الأكثر تميزًا وطلبًا" : "Handpicked favorites"}</span>
              <h2 id="landing-picks-title">{ar ? "مختاراتنا لك" : "Signature Picks"}</h2>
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
                cartQuantity={simpleCartQtyByProduct.get(product._id) ?? 0}
                onQuickAdd={onQuickAdd}
                onQuickChangeQty={onQuickChangeQty}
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

      <ScrollReveal variant="up">
        <Locations locations={data.locations} language={language} t={t} />
      </ScrollReveal>

      <Suspense fallback={null}>
        <ScrollReveal variant="up" delay={60}>
          <FeedbackSection language={language} reviews={data.publicReviews ?? []} />
        </ScrollReveal>
      </Suspense>
    </div>
  );
}
