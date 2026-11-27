import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Search, X } from "lucide-react";
import { CategorySidebar } from "./components/CategorySidebar";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { Locations } from "./components/Locations";
import { MenuSkeleton } from "./components/MenuSkeleton";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { ScrollToTop } from "./components/ScrollToTop";
import { getCopy } from "./copy";
import type { Language, MenuData, Product, Theme } from "./types";
import { localize } from "./utils";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

function getInitialTheme(): Theme {
  const savedTheme = localStorage.getItem("menu-theme");
  if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

async function fetchMenu(): Promise<MenuData> {
  const response = await fetch(`${API_URL}/public/waleed-eltantawy/menu`, { cache: "no-store" });
  if (!response.ok) throw new Error("Menu request failed");
  return response.json();
}

export function App() {
  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const menuQuery = useQuery({ queryKey: ["public-menu"], queryFn: fetchMenu, staleTime: 60_000 });
  const text = getCopy(language);
  const t = (value: Parameters<typeof localize>[0]) => localize(value, language);

  useEffect(() => {
    const firstCategory = menuQuery.data?.categories[0];
    if (firstCategory && !selectedCategoryId) setSelectedCategoryId(firstCategory._id);
  }, [menuQuery.data, selectedCategoryId]);

  useEffect(() => {
    localStorage.setItem("menu-theme", theme);
  }, [theme]);

  const selectedCategory = menuQuery.data?.categories.find((category) => category._id === selectedCategoryId);
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (menuQuery.data?.products ?? []).filter((product) => {
      const belongsToCategory = product.categoryId === selectedCategoryId;
      const matchesSearch = !query || `${product.name.ar} ${product.name.en} ${product.description.ar} ${product.description.en}`.toLocaleLowerCase().includes(query);
      return belongsToCategory && matchesSearch;
    });
  }, [menuQuery.data, search, selectedCategoryId]);

  if (menuQuery.isLoading) return <MenuSkeleton />;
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
    <div className={`menu-app layout-${data.branding.layout || "grid"} card-style-${data.branding.cardStyle || "soft"}`} dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme} style={themeStyles}>
      <Header branding={data.branding} language={language} t={t} theme={theme} onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")} onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")} />
      <main className="shell">
        <div className="menu-layout">
          <CategorySidebar categories={data.categories} selectedId={selectedCategoryId} language={language} t={t} onSelect={chooseCategory} />
          <section className="menu-content" aria-live="polite">
            <div className="category-heading">
              <div><span>{t(selectedCategory?.description)}</span><h2>{t(selectedCategory?.name)}</h2></div>
              <b>{visibleProducts.length}</b>
            </div>
            <div className="search-box">
              <Search aria-hidden="true" /><input aria-label={text.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text.search} />
              {search && <button onClick={() => setSearch("")} aria-label={text.close}><X /></button>}
            </div>
            {visibleProducts.length ? (
              <div className="product-grid" key={selectedCategoryId}>{visibleProducts.map((product, index) => <ProductCard key={product._id} product={product} index={index} language={language} t={t} showImage={data.branding.showProductImages} onOpen={() => setSelectedProduct(product)} />)}</div>
            ) : (
              <div className="empty-state"><Search /><h3>{search ? text.noMatches : text.noItems}</h3></div>
            )}
          </section>
        </div>
        <Locations locations={data.locations} language={language} t={t} />
      </main>
      <Footer data={data} language={language} t={t} />
      {selectedProduct && <ProductModal product={selectedProduct} language={language} t={t} onClose={() => setSelectedProduct(null)} />}
      <ScrollToTop label={text.backToTop} />
      <a className="location-fab" href="#locations" aria-label={text.locations}><MapPin /></a>
    </div>
  );
}
