import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LuArrowUpDown as ArrowUpDown,
  LuCheck as Check,
  LuClock as Clock,
  LuGrip as Grip,
  LuList as ListIcon,
  LuMapPin as MapPin,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuX as X,
} from "react-icons/lu";
import { addOfferToCart, addProductToCart, readCart, writeCart, type CartLine } from "./cart";
import { CategorySidebar } from "./components/CategorySidebar";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { Locations } from "./components/Locations";
import { MenuSkeleton } from "./components/MenuSkeleton";
import { ProductCard } from "./components/ProductCard";
import { ScrollReveal } from "./components/ScrollReveal";
import { ScrollToTop } from "./components/ScrollToTop";
import { getCopy } from "./copy";
import type { Language, MenuData, Offer, Product, SmartBadgeKey, Theme } from "./types";
import { findProductByParam, getProductSlug, getTenantSlug, localize } from "./utils";
import { filterProducts, type ProductSort, type ProductUnitFilter } from "./productSearch";
import { recordMenuEvent } from "./insights";
import { dismissPwaSplash, isStandalonePwa } from "./pwa";
import { applyDynamicSeo } from "./seo";
import { evaluateWorkingHours, getClosedCopy } from "./workingHours";

const CartDrawer = lazy(() => import("./components/CartDrawer").then((m) => ({ default: m.CartDrawer })));
const FeedbackSection = lazy(() => import("./components/FeedbackSection").then((m) => ({ default: m.FeedbackSection })));
const OffersBanner = lazy(() => import("./components/OffersBanner").then((m) => ({ default: m.OffersBanner })));
const ProductModal = lazy(() => import("./components/ProductModal").then((m) => ({ default: m.ProductModal })));

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const MENU_CACHE_PREFIX = "waleed-menu-cache-v1:";
const MENU_CACHE_MAX_AGE_MS = 10 * 60_000;

function readMenuCache(slug: string): { data: MenuData; savedAt: number } | undefined {
  try {
    const raw = localStorage.getItem(`${MENU_CACHE_PREFIX}${slug}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { data?: MenuData; savedAt?: number };
    if (!parsed?.data || typeof parsed.savedAt !== "number") return undefined;
    if (Date.now() - parsed.savedAt > MENU_CACHE_MAX_AGE_MS) return undefined;
    return { data: parsed.data, savedAt: parsed.savedAt };
  } catch {
    return undefined;
  }
}

function writeMenuCache(slug: string, data: MenuData): void {
  try {
    localStorage.setItem(`${MENU_CACHE_PREFIX}${slug}`, JSON.stringify({ data, savedAt: Date.now() }));
  } catch {
    /* Ignore storage quota errors. */
  }
}

function getInitialTheme(): Theme {
  const savedTheme = localStorage.getItem("menu-theme");
  if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getInitialViewMode(): "grid" | "list" {
  const saved = localStorage.getItem("menu-view-mode");
  return saved === "list" ? "list" : "grid";
}

async function fetchMenu(): Promise<MenuData> {
  const slug = getTenantSlug();
  const response = await fetch(`${API_URL}/public/${encodeURIComponent(slug)}/menu`);
  if (!response.ok) throw new Error("Menu request failed");
  const data = (await response.json()) as MenuData;
  writeMenuCache(slug, data);
  return data;
}

function syncProductUrlParam(productId: string | null) {
  try {
    const url = new URL(window.location.href);
    if (productId) url.searchParams.set("product", productId);
    else url.searchParams.delete("product");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* Ignore history errors in restricted environments. */
  }
}

export function App() {
  const slug = getTenantSlug();
  const cachedMenu = useMemo(() => readMenuCache(slug), [slug]);
  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [viewMode, setViewMode] = useState<"grid" | "list">(getInitialViewMode);
  const [search, setSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [smartBadgeFilter, setSmartBadgeFilter] = useState<SmartBadgeKey | "all">("all");
  const [salesUnitFilter, setSalesUnitFilter] = useState<ProductUnitFilter>("all");
  const [sortBy, setSortBy] = useState<ProductSort>("default");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMounted, setCartMounted] = useState(false);
  const [cartToast, setCartToast] = useState("");
  const [offerError, setOfferError] = useState("");
  const [clockTick, setClockTick] = useState(() => Date.now());
  const menuViewRecorded = useRef(false);
  const deepLinkApplied = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const pwaMountedAtRef = useRef<number>(Date.now());
  const isPwaRef = useRef<boolean>(isStandalonePwa());
  const menuQuery = useQuery({
    queryKey: ["public-menu", slug],
    queryFn: fetchMenu,
    staleTime: 60_000,
    initialData: cachedMenu?.data,
    initialDataUpdatedAt: cachedMenu?.savedAt,
  });
  const text = getCopy(language);
  const t = (value: Parameters<typeof localize>[0]) => localize(value, language);

  useEffect(() => {
    const firstCategory = menuQuery.data?.categories[0];
    if (firstCategory && !selectedCategoryId) setSelectedCategoryId(firstCategory._id);
  }, [menuQuery.data, selectedCategoryId]);

  useEffect(() => {
    if (!menuQuery.data || deepLinkApplied.current) return;
    deepLinkApplied.current = true;
    const requested = new URLSearchParams(window.location.search).get("product")?.trim();
    if (!requested) return;
    const match = findProductByParam(requested, menuQuery.data.products);
    if (match) {
      setSelectedCategoryId(match.categoryId);
      setSelectedProduct(match);
      syncProductUrlParam(getProductSlug(match, menuQuery.data.products));
    }
  }, [menuQuery.data]);

  useEffect(() => {
    localStorage.setItem("menu-theme", theme);
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#0d1d1c" : "#186462");
  }, [theme]);

  useEffect(() => {
    if (!isPwaRef.current) {
      dismissPwaSplash(document, 0);
      return;
    }
    document.documentElement.classList.add("pwa-standalone");
    const safetyTimer = window.setTimeout(() => {
      dismissPwaSplash(document);
    }, 4000);
    return () => window.clearTimeout(safetyTimer);
  }, []);

  useEffect(() => {
    if (!isPwaRef.current) return;
    if (menuQuery.isLoading) return;
    const elapsed = Date.now() - pwaMountedAtRef.current;
    const remaining = Math.max(0, 450 - elapsed);
    const timer = window.setTimeout(() => {
      dismissPwaSplash(document);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [menuQuery.isLoading]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  useEffect(() => { localStorage.setItem("menu-view-mode", viewMode); }, [viewMode]);

  useEffect(() => { writeCart(cart); }, [cart]);

  useEffect(() => {
    if (menuQuery.data && !menuViewRecorded.current) {
      menuViewRecorded.current = true;
      void recordMenuEvent("menu_view", language);
    }
  }, [menuQuery.data, language]);

  useEffect(() => {
    if (cartOpen || !cartMounted) return;
    const timer = window.setTimeout(() => setCartMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [cartOpen, cartMounted]);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const showCartToast = (message: string) => {
    setCartToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setCartToast(""), 3200);
  };

  const openCart = () => {
    setCartToast("");
    setCartMounted(true);
    window.requestAnimationFrame(() => setCartOpen(true));
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    syncProductUrlParam(getProductSlug(product, menuQuery.data?.products ?? []));
    void recordMenuEvent("product_view", language, product._id);
  };

  const closeProduct = () => {
    setSelectedProduct(null);
    syncProductUrlParam(null);
  };

  const addToCart = (line: CartLine) => {
    try {
      setCart((current) => addProductToCart(current, line));
      void recordMenuEvent("add_to_cart", language, line.productId);
      const itemTitle = t(line.productName) || (language === "ar" ? "الصنف" : "Item");
      showCartToast(
        language === "ar"
          ? `تمت إضافة «${itemTitle}» إلى السلة`
          : `Added "${itemTitle}" to your cart`,
      );
    } catch {
      setOfferError(language === "ar" ? "السلة ممتلئة. احذف بعض الأصناف قبل الإضافة." : "Your cart is full. Remove some items before adding more.");
    }
  };

  const chooseOffer = (offer: Offer) => {
    try {
      setCart(addOfferToCart(cart, offer));
      setOfferError("");
      openCart();
      for (const item of offer.items) void recordMenuEvent("add_to_cart", language, item.productId);
    } catch {
      setOfferError(language === "ar" ? "السلة ممتلئة. احذف بعض الأصناف قبل إضافة العرض." : "Your cart is full. Remove some items before adding this offer.");
    }
  };

  const selectedCategory = menuQuery.data?.categories.find((category) => category._id === selectedCategoryId);

  useEffect(() => {
    if (!menuQuery.data) return;
    applyDynamicSeo({
      data: menuQuery.data,
      language,
      selectedCategory,
      selectedProduct,
    });
  }, [menuQuery.data, language, selectedCategory, selectedProduct]);
  const searching = Boolean(search.trim());
  const hasAnyFilter = availableOnly || discountedOnly || featuredOnly || smartBadgeFilter !== "all" || salesUnitFilter !== "all";
  const showSmartBadges = menuQuery.data?.branding.showSmartBadges !== false;
  const availableSmartBadges = useMemo(() => {
    const found = new Set<SmartBadgeKey>();
    if (!showSmartBadges) return found;
    for (const product of menuQuery.data?.products ?? []) {
      for (const badge of product.smartBadges ?? []) found.add(badge);
    }
    return found;
  }, [menuQuery.data, showSmartBadges]);
  const hasKgProducts = useMemo(
    () => (menuQuery.data?.products ?? []).some((product) => product.salesUnit === "kg"),
    [menuQuery.data],
  );
  const visibleProducts = useMemo(
    () =>
      filterProducts(menuQuery.data?.products ?? [], selectedCategoryId, search, {
        availableOnly,
        discountedOnly,
        featuredOnly,
        smartBadge: showSmartBadges ? smartBadgeFilter : "all",
        salesUnit: salesUnitFilter,
        sortBy,
        language,
      }),
    [menuQuery.data, search, selectedCategoryId, availableOnly, discountedOnly, featuredOnly, smartBadgeFilter, showSmartBadges, salesUnitFilter, sortBy, language],
  );
  const resetMenuFilters = () => {
    setAvailableOnly(false);
    setDiscountedOnly(false);
    setFeaturedOnly(false);
    setSmartBadgeFilter("all");
    setSalesUnitFilter("all");
    setSortBy("default");
    setSearch("");
  };

  if (menuQuery.isLoading) return <MenuSkeleton theme={theme} language={language} />;
  if (menuQuery.isError || !menuQuery.data) return (
    <main className="center" dir={language === "ar" ? "rtl" : "ltr"}>
      <img src="/logo.png" alt="" /><h1>{text.loadingError}</h1>
      <button onClick={() => menuQuery.refetch()}>{text.retry}</button>
    </main>
  );

  const data = menuQuery.data;
  const workingHoursStatus = evaluateWorkingHours(data.tenant.workingHours, new Date(clockTick));
  const closedCopy = !workingHoursStatus.isOpen ? getClosedCopy(workingHoursStatus, language) : null;
  const themeStyles = {
    "--brand": data.branding.primaryColor,
    "--gold": data.branding.secondaryColor,
    "--cream": data.branding.backgroundColor,
    "--font-ar": data.branding.arabicFont || "Cairo",
    "--font-en": data.branding.englishFont || "Inter",
  } as React.CSSProperties;

  const chooseCategory = (id: string) => {
    setSelectedCategoryId(id);
    setSearch("");
    document.querySelector(".menu-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className={`menu-app layout-${viewMode} card-style-${data.branding.cardStyle || "soft"}`} dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme} style={themeStyles}>
      <Header branding={data.branding} language={language} t={t} theme={theme} onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")} onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")} />
      <main className="shell">
        {closedCopy && (
          <section className="closed-hours-banner" role="status" aria-live="polite">
            <div className="closed-hours-icon" aria-hidden="true">
              <Clock />
            </div>
            <div className="closed-hours-copy">
              <span className="closed-hours-badge">{closedCopy.badge}</span>
              <h2>{closedCopy.headline}</h2>
              <p>{closedCopy.body}</p>
              <div className="closed-hours-meta">
                <span><Clock aria-hidden="true" /> {closedCopy.hoursLabel}</span>
                <span className="closed-hours-next">{closedCopy.nextOpenText}</span>
              </div>
            </div>
          </section>
        )}
        {(data.offers?.length ?? 0) > 0 && (
          <Suspense fallback={<div className="offers-banner-placeholder skeleton" aria-hidden="true" />}>
            <ScrollReveal variant="scale">
              <OffersBanner offers={data.offers ?? []} language={language} t={t} onChoose={chooseOffer} error={offerError} />
            </ScrollReveal>
          </Suspense>
        )}
        <div className="menu-layout">
          <CategorySidebar categories={data.categories} selectedId={selectedCategoryId} language={language} t={t} onSelect={chooseCategory} />
          <section className="menu-content" aria-live="polite">
            <div className="category-heading">
              <div><span>{searching ? text.searchAcrossCategories : t(selectedCategory?.description)}</span><h2>{searching ? text.searchResults : t(selectedCategory?.name)}</h2></div>
              <div className="category-heading-actions">
                <div className="view-toggle" role="group" aria-label={language === "ar" ? "طريقة عرض المنتجات" : "Product view mode"}>
                  <button
                    type="button"
                    className={viewMode === "grid" ? "active" : ""}
                    aria-pressed={viewMode === "grid"}
                    aria-label={language === "ar" ? "عرض شبكي" : "Grid view"}
                    title={language === "ar" ? "عرض شبكي" : "Grid view"}
                    onClick={() => setViewMode("grid")}
                  >
                    <Grip aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={viewMode === "list" ? "active" : ""}
                    aria-pressed={viewMode === "list"}
                    aria-label={language === "ar" ? "عرض قائمة" : "List view"}
                    title={language === "ar" ? "عرض قائمة" : "List view"}
                    onClick={() => setViewMode("list")}
                  >
                    <ListIcon aria-hidden="true" />
                  </button>
                </div>
                <b>{visibleProducts.length}</b>
              </div>
            </div>
            <div className="search-box">
              <Search aria-hidden="true" /><input aria-label={text.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text.search} />
              {search && <button onClick={() => setSearch("")} aria-label={text.close}><X /></button>}
            </div>
            <div className="menu-controls">
              <div className="menu-filter-chips" role="group" aria-label={language === "ar" ? "تصفية المنتجات" : "Filter products"}>
                <button
                  type="button"
                  className={`menu-filter-chip ${!hasAnyFilter ? "active" : ""}`}
                  aria-pressed={!hasAnyFilter}
                  onClick={() => { setAvailableOnly(false); setDiscountedOnly(false); setFeaturedOnly(false); setSmartBadgeFilter("all"); setSalesUnitFilter("all"); }}
                >
                  {language === "ar" ? "الكل" : "All"}
                </button>
                <button
                  type="button"
                  className={`menu-filter-chip ${availableOnly ? "active" : ""}`}
                  aria-pressed={availableOnly}
                  onClick={() => setAvailableOnly((cur) => !cur)}
                >
                  {language === "ar" ? "متوفر الآن" : "Available"}
                </button>
                <button
                  type="button"
                  className={`menu-filter-chip ${discountedOnly ? "active" : ""}`}
                  aria-pressed={discountedOnly}
                  onClick={() => setDiscountedOnly((cur) => !cur)}
                >
                  {language === "ar" ? "خصومات" : "On sale"}
                </button>
                <button
                  type="button"
                  className={`menu-filter-chip ${featuredOnly ? "active" : ""}`}
                  aria-pressed={featuredOnly}
                  onClick={() => setFeaturedOnly((cur) => !cur)}
                >
                  {language === "ar" ? "مميز" : "Featured"}
                </button>
                {availableSmartBadges.has("most_ordered") && (
                  <button
                    type="button"
                    className={`menu-filter-chip ${smartBadgeFilter === "most_ordered" ? "active" : ""}`}
                    aria-pressed={smartBadgeFilter === "most_ordered"}
                    onClick={() => setSmartBadgeFilter((cur) => (cur === "most_ordered" ? "all" : "most_ordered"))}
                  >
                    {language === "ar" ? "الأكثر طلبًا" : "Most ordered"}
                  </button>
                )}
                {availableSmartBadges.has("most_viewed") && (
                  <button
                    type="button"
                    className={`menu-filter-chip ${smartBadgeFilter === "most_viewed" ? "active" : ""}`}
                    aria-pressed={smartBadgeFilter === "most_viewed"}
                    onClick={() => setSmartBadgeFilter((cur) => (cur === "most_viewed" ? "all" : "most_viewed"))}
                  >
                    {language === "ar" ? "الأكثر مشاهدة" : "Most viewed"}
                  </button>
                )}
                {availableSmartBadges.has("new") && (
                  <button
                    type="button"
                    className={`menu-filter-chip ${smartBadgeFilter === "new" ? "active" : ""}`}
                    aria-pressed={smartBadgeFilter === "new"}
                    onClick={() => setSmartBadgeFilter((cur) => (cur === "new" ? "all" : "new"))}
                  >
                    {language === "ar" ? "جديد" : "New"}
                  </button>
                )}
                {hasKgProducts && (
                  <button
                    type="button"
                    className={`menu-filter-chip ${salesUnitFilter === "kg" ? "active" : ""}`}
                    aria-pressed={salesUnitFilter === "kg"}
                    onClick={() => setSalesUnitFilter((cur) => (cur === "kg" ? "all" : "kg"))}
                  >
                    {language === "ar" ? "بالكيلو" : "By kg"}
                  </button>
                )}
              </div>

              <label className="menu-sort-box">
                <ArrowUpDown aria-hidden="true" />
                <select
                  aria-label={language === "ar" ? "ترتيب المنتجات" : "Sort products"}
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as ProductSort)}
                >
                  <option value="default">{language === "ar" ? "الترتيب الافتراضي" : "Default order"}</option>
                  <option value="price-asc">{language === "ar" ? "السعر: الأقل أولًا" : "Price: Low to High"}</option>
                  <option value="price-desc">{language === "ar" ? "السعر: الأعلى أولًا" : "Price: High to Low"}</option>
                  <option value="featured">{language === "ar" ? "المميزة أولًا" : "Featured first"}</option>
                  <option value="name-asc">{language === "ar" ? "الاسم (أ - ي)" : "Name (A–Z)"}</option>
                </select>
              </label>
            </div>
            {visibleProducts.length ? (
              <div className="product-grid" key={searching ? "search" : selectedCategoryId}>{visibleProducts.map((product, index) => <ProductCard key={product._id} product={product} index={index} language={language} t={t} categoryName={searching ? data.categories.find((category) => category._id === product.categoryId)?.name : undefined} showImage={data.branding.showProductImages} showSmartBadges={showSmartBadges} onOpen={() => openProduct(product)} />)}</div>
            ) : (
              <div className="empty-state">
                <Search />
                <h3>{search || hasAnyFilter ? text.noMatches : text.noItems}</h3>
                {(search || hasAnyFilter || sortBy !== "default") && (
                  <button type="button" className="empty-reset-btn" onClick={resetMenuFilters}>
                    <RotateCcw aria-hidden="true" />
                    <span>{language === "ar" ? "إعادة ضبط الفلاتر" : "Reset filters"}</span>
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
        <ScrollReveal variant="up">
          <Locations locations={data.locations} language={language} t={t} />
        </ScrollReveal>
        <Suspense fallback={null}>
          <ScrollReveal variant="up" delay={60}>
            <FeedbackSection language={language} />
          </ScrollReveal>
        </Suspense>
      </main>
      <ScrollReveal variant="fade">
        <Footer data={data} language={language} t={t} />
      </ScrollReveal>
      {selectedProduct && (
        <Suspense fallback={null}>
          <ProductModal
            key={selectedProduct._id}
            product={selectedProduct}
            productSlug={getProductSlug(selectedProduct, data.products)}
            language={language}
            t={t}
            onClose={closeProduct}
            onAdd={addToCart}
          />
        </Suspense>
      )}
      {cartToast && !cartOpen && (
        <div className="cart-toast" role="status" aria-live="polite">
          <span className="cart-toast-check" aria-hidden="true"><Check /></span>
          <span className="cart-toast-msg">{cartToast}</span>
          <button type="button" className="cart-toast-cta" onClick={openCart}>
            {language === "ar" ? "عرض السلة" : "View cart"}
          </button>
        </div>
      )}
      {!selectedProduct && <button className="cart-fab" onClick={openCart} aria-label={language === "ar" ? `السلة: ${cart.length} أصناف` : `Cart: ${cart.length} items`}><ShoppingBag /><span>{cart.length}</span></button>}
      {cartMounted && (
        <Suspense fallback={null}>
          <CartDrawer open={cartOpen} lines={cart} products={data.products} offers={data.offers ?? []} language={language} t={t} whatsapp={data.tenant.orderingWhatsapp} workingHoursStatus={workingHoursStatus} onChange={setCart} onClose={() => setCartOpen(false)} onCheckoutClick={() => { void recordMenuEvent("checkout_click", language); }} />
        </Suspense>
      )}
      <ScrollToTop label={text.backToTop} />
      <a className="location-fab" href="#locations" aria-label={text.locations}><MapPin /></a>
    </div>
  );
}
