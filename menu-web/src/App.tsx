import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LuArrowUpDown as ArrowUpDown,
  LuGrip as Grip,
  LuList as ListIcon,
  LuMapPin as MapPin,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuShoppingBag as ShoppingBag,
  LuX as X,
} from "react-icons/lu";
import { addOfferToCart, addProductToCart, readCart, writeCart, type CartLine } from "./cart";
import { CartDrawer } from "./components/CartDrawer";
import { CategorySidebar } from "./components/CategorySidebar";
import { Footer } from "./components/Footer";
import { FeedbackSection } from "./components/FeedbackSection";
import { Header } from "./components/Header";
import { Locations } from "./components/Locations";
import { MenuSkeleton } from "./components/MenuSkeleton";
import { OffersBanner } from "./components/OffersBanner";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { ScrollToTop } from "./components/ScrollToTop";
import { getCopy } from "./copy";
import type { Language, MenuData, Offer, Product, Theme } from "./types";
import { getTenantSlug, localize } from "./utils";
import { filterProducts, type ProductSort, type ProductUnitFilter } from "./productSearch";
import { recordMenuEvent } from "./insights";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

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
  const response = await fetch(`${API_URL}/public/${encodeURIComponent(getTenantSlug())}/menu`, { cache: "no-store" });
  if (!response.ok) throw new Error("Menu request failed");
  return response.json();
}

export function App() {
  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [viewMode, setViewMode] = useState<"grid" | "list">(getInitialViewMode);
  const [search, setSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [salesUnitFilter, setSalesUnitFilter] = useState<ProductUnitFilter>("all");
  const [sortBy, setSortBy] = useState<ProductSort>("default");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMounted, setCartMounted] = useState(false);
  const [offerError, setOfferError] = useState("");
  const menuViewRecorded = useRef(false);
  const menuQuery = useQuery({ queryKey: ["public-menu"], queryFn: fetchMenu, staleTime: 60_000 });
  const text = getCopy(language);
  const t = (value: Parameters<typeof localize>[0]) => localize(value, language);

  useEffect(() => {
    const firstCategory = menuQuery.data?.categories[0];
    if (firstCategory && !selectedCategoryId) setSelectedCategoryId(firstCategory._id);
  }, [menuQuery.data, selectedCategoryId]);

  useEffect(() => {
    localStorage.setItem("menu-theme", theme);
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#0d1d1c" : "#103f3e");
  }, [theme]);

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

  const openCart = () => {
    setCartMounted(true);
    window.requestAnimationFrame(() => setCartOpen(true));
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    void recordMenuEvent("product_view", language, product._id);
  };

  const addToCart = (line: CartLine) => {
    try {
      setCart((current) => addProductToCart(current, line));
      void recordMenuEvent("add_to_cart", language, line.productId);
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
  const searching = Boolean(search.trim());
  const hasAnyFilter = availableOnly || discountedOnly || featuredOnly || salesUnitFilter !== "all";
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
        salesUnit: salesUnitFilter,
        sortBy,
        language,
      }),
    [menuQuery.data, search, selectedCategoryId, availableOnly, discountedOnly, featuredOnly, salesUnitFilter, sortBy, language],
  );
  const resetMenuFilters = () => {
    setAvailableOnly(false);
    setDiscountedOnly(false);
    setFeaturedOnly(false);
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
        <OffersBanner offers={data.offers ?? []} language={language} t={t} onChoose={chooseOffer} error={offerError} />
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
                  onClick={() => { setAvailableOnly(false); setDiscountedOnly(false); setFeaturedOnly(false); setSalesUnitFilter("all"); }}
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
              <div className="product-grid" key={searching ? "search" : selectedCategoryId}>{visibleProducts.map((product, index) => <ProductCard key={product._id} product={product} index={index} language={language} t={t} categoryName={searching ? data.categories.find((category) => category._id === product.categoryId)?.name : undefined} showImage={data.branding.showProductImages} onOpen={() => openProduct(product)} />)}</div>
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
        <Locations locations={data.locations} language={language} t={t} />
        <FeedbackSection language={language} />
      </main>
      <Footer data={data} language={language} t={t} />
      {selectedProduct && <ProductModal key={selectedProduct._id} product={selectedProduct} language={language} t={t} onClose={() => setSelectedProduct(null)} onAdd={addToCart} />}
      {!selectedProduct && <button className="cart-fab" onClick={openCart} aria-label={language === "ar" ? `السلة: ${cart.length} أصناف` : `Cart: ${cart.length} items`}><ShoppingBag /><span>{cart.length}</span></button>}
      {cartMounted && <CartDrawer open={cartOpen} lines={cart} products={data.products} offers={data.offers ?? []} language={language} t={t} whatsapp={data.tenant.orderingWhatsapp} onChange={setCart} onClose={() => setCartOpen(false)} onCheckoutClick={() => { void recordMenuEvent("checkout_click", language); }} />}
      <ScrollToTop label={text.backToTop} />
      <a className="location-fab" href="#locations" aria-label={text.locations}><MapPin /></a>
    </div>
  );
}
