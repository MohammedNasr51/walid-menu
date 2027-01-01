import { Suspense, lazy, startTransition, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import {
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuCircleHelp as HelpCircle,
  LuGrip as Grip,
  LuList as ListIcon,
  LuMapPin as MapPin,
  LuMessageSquareHeart as MessageSquareHeart,
  LuRefreshCw as RefreshCw,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuShare2 as Share2,
  LuShoppingBag as ShoppingBag,
  LuSlidersHorizontal as SlidersHorizontal,
  LuWifiOff as WifiOff,
  LuX as X,
} from "react-icons/lu";
import { addOfferToCart, addProductToCart, cartItemCount, cartTotal, isPackedOfferLine, readCart, removeCartLine, updateOfferQuantity, writeCart, type CartLine } from "./cart";
import { CategorySidebar, type CategoryGroupMeta } from "./components/CategorySidebar";
import { FilterModal } from "./components/FilterModal";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { LandingPage } from "./components/LandingPage";
import { MenuSkeleton } from "./components/MenuSkeleton";
import { MenuTour, hasCompletedMenuTour } from "./components/MenuTour";
import { ProductCard } from "./components/ProductCard";
import { ProductModal } from "./components/ProductModal";
import { PwaInstallPrompt } from "./components/PwaInstallPrompt";
import { ScrollReveal } from "./components/ScrollReveal";
import { ScrollToTop } from "./components/ScrollToTop";
import { getCopy } from "./copy";
import type { Language, MenuData, Offer, Product, SmartBadgeKey, Theme } from "./types";
import {
  buildCartPath,
  buildLandingPath,
  buildMenuPath,
  buildProductPath,
  findCategoryByParam,
  findProductByParam,
  formatMoney,
  getCategorySlug,
  getProductSlug,
  getTenantSlug,
  localize,
  parseMenuRoute,
  type MenuRoute,
} from "./utils";
import { ALL_CATEGORY_ID, filterProducts, type ProductSort, type ProductUnitFilter } from "./productSearch";
import { getRecommendedProducts } from "./recommendations";
import { recordMenuEvent } from "./insights";
import { dismissPwaSplash, isStandalonePwa } from "./pwa";
import { applyDynamicSeo } from "./seo";
import { useFocusTrap } from "./hooks/useFocusTrap";
import { deriveThemeColorTokens } from "./themeColors";
import { evaluateWorkingHours, getClosedCopy, getOpenCopy } from "./workingHours";

const loadCartDrawer = () => import("./components/CartDrawer");
const CartDrawer = lazy(() => loadCartDrawer().then((m) => ({ default: m.CartDrawer })));

let cartPreloaded = false;
const preloadCartDrawer = () => {
  if (cartPreloaded) return;
  cartPreloaded = true;
  void loadCartDrawer();
};

const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? "https://api.waleed-eltantawy.com/api" : "http://localhost:4000/api");
const MENU_CACHE_PREFIX = "waleed-menu-cache-v1:";
const FAVORITES_CACHE_PREFIX = "waleed-menu-favorites-v1:";
const MENU_CACHE_MAX_AGE_MS = 10 * 60_000;

function readFavorites(slug: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(`${FAVORITES_CACHE_PREFIX}${slug}`) || "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeFavorites(slug: string, ids: string[]): void {
  try {
    localStorage.setItem(`${FAVORITES_CACHE_PREFIX}${slug}`, JSON.stringify(ids));
  } catch {
    /* Ignore storage quota errors. */
  }
}

function readMenuCache(slug: string, allowStale = false): { data: MenuData; savedAt: number } | undefined {
  try {
    const raw = localStorage.getItem(`${MENU_CACHE_PREFIX}${slug}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { data?: MenuData; savedAt?: number };
    if (!parsed?.data || typeof parsed.savedAt !== "number") return undefined;
    if (!allowStale && Date.now() - parsed.savedAt > MENU_CACHE_MAX_AGE_MS) return undefined;
    return { data: parsed.data, savedAt: parsed.savedAt };
  } catch {
    return undefined;
  }
}

function writeMenuCache(slug: string, data: MenuData): void {
  const persist = () => {
    try {
      localStorage.setItem(`${MENU_CACHE_PREFIX}${slug}`, JSON.stringify({ data, savedAt: Date.now() }));
    } catch {
      /* Ignore storage quota errors. */
    }
  };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback(persist, { timeout: 1500 });
  } else {
    setTimeout(persist, 0);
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

class MenuFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "MenuFetchError";
    this.status = status;
  }
}

async function fetchMenu(): Promise<MenuData> {
  const slug = getTenantSlug();
  try {
    const response = await fetch(`${API_URL}/public/${encodeURIComponent(slug)}/menu`, {
      cache: "no-cache",
    });
    if (!response.ok) {
      if (response.status === 503) {
        const stale = readMenuCache(slug, true);
        if (stale) return stale.data;
      }
      throw new MenuFetchError("Menu request failed", response.status);
    }
    const data = (await response.json()) as MenuData;
    writeMenuCache(slug, data);
    return data;
  } catch (error) {
    if (error instanceof MenuFetchError && error.status === 404) {
      throw error;
    }
    const stale = readMenuCache(slug, true);
    if (stale) return stale.data;
    throw error;
  }
}

const VALID_SORTS = new Set<ProductSort>(["default", "price-asc", "price-desc", "featured", "name-asc"]);
const VALID_BADGES = new Set<SmartBadgeKey>(["most_ordered", "most_viewed", "new"]);

function readInitialMenuFilters() {
  if (typeof window === "undefined") {
    return {
      cat: "",
      sub: "",
      q: "",
      sort: "default" as ProductSort,
      avail: false,
      sale: false,
      feat: false,
      fav: false,
      badge: "all" as SmartBadgeKey | "all",
      unit: "all" as ProductUnitFilter,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const rawSort = params.get("sort") as ProductSort | null;
  const rawBadge = params.get("badge") as SmartBadgeKey | null;
  const rawUnit = params.get("unit");
  return {
    cat: params.get("cat")?.trim() || "",
    sub: params.get("sub")?.trim() || "",
    q: params.get("q") || "",
    sort: rawSort && VALID_SORTS.has(rawSort) ? rawSort : "default",
    avail: params.get("avail") === "1",
    sale: params.get("sale") === "1",
    feat: params.get("feat") === "1",
    fav: params.get("fav") === "1",
    badge: (rawBadge && VALID_BADGES.has(rawBadge) ? rawBadge : "all") as SmartBadgeKey | "all",
    unit: (rawUnit === "kg" ? "kg" : "all") as ProductUnitFilter,
  };
}

export function App() {
  const [route, setRoute] = useState<MenuRoute>(() => parseMenuRoute());
  const initialFilters = useMemo(readInitialMenuFilters, []);
  const slug = getTenantSlug();
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine === false : false,
  );
  const cachedMenu = useMemo(() => readMenuCache(slug, true), [slug]);
  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [viewMode, setViewMode] = useState<"grid" | "list">(getInitialViewMode);
  const [search, setSearch] = useState(initialFilters.q);
  const [availableOnly, setAvailableOnly] = useState(initialFilters.avail);
  const [discountedOnly, setDiscountedOnly] = useState(initialFilters.sale);
  const [featuredOnly, setFeaturedOnly] = useState(initialFilters.feat);
  const [favoritesOnly, setFavoritesOnly] = useState(initialFilters.fav);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavorites(slug));
  const [smartBadgeFilter, setSmartBadgeFilter] = useState<SmartBadgeKey | "all">(initialFilters.badge);
  const [salesUnitFilter, setSalesUnitFilter] = useState<ProductUnitFilter>(initialFilters.unit);
  const [sortBy, setSortBy] = useState<ProductSort>(initialFilters.sort);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialFilters.cat);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState(initialFilters.sub);
  const [cart, setCart] = useState<CartLine[]>(readCart);
  const [cartMounted, setCartMounted] = useState(() => parseMenuRoute().view === "cart");
  const [cartOpen, setCartOpen] = useState(() => parseMenuRoute().view === "cart");
  const [offerError, setOfferError] = useState("");
  const [offersReady, setOffersReady] = useState(false);
  const [cartBump, setCartBump] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourPreviewProduct, setTourPreviewProduct] = useState<Product | null>(null);
  const tourAutoStartedRef = useRef(false);
  const [menuUpdateAvailable, setMenuUpdateAvailable] = useState(false);
  const [menuRefreshing, setMenuRefreshing] = useState(false);
  const [pendingScrollToFeedback, setPendingScrollToFeedback] = useState(false);
  const loadedMenuVersionRef = useRef<string | null>(null);
  const latestMenuVersionRef = useRef<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px)").matches
      : true,
  );
  const [lastBaseView, setLastBaseView] = useState<"landing" | "menu">(() =>
    parseMenuRoute().view === "landing" ? "landing" : "menu",
  );
  const [pwaFreshTimedOut, setPwaFreshTimedOut] = useState(false);
  const [workingHoursTick, setWorkingHoursTick] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const menuViewRecorded = useRef(false);
  const inAppDepthRef = useRef(0);
  const pwaMountedAtRef = useRef<number>(Date.now());
  const isPwaRef = useRef<boolean>(isStandalonePwa());
  const pwaDismissedRef = useRef(false);
  const notFoundModalRef = useRef<HTMLDivElement>(null);
  const cartFabRef = useRef<HTMLButtonElement>(null);
  const prevRouteViewRef = useRef<MenuRoute["view"]>(route.view);
  const prevCartCountRef = useRef<number | null>(null);
  const markOffersReady = useCallback(() => setOffersReady(true), []);
  const menuQuery = useQuery({
    queryKey: ["public-menu", slug],
    queryFn: fetchMenu,
    networkMode: "always",
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
      if (error instanceof MenuFetchError && error.status === 404) return false;
      return failureCount < 2;
    },
    placeholderData: cachedMenu?.data,
  });
  const menuRefetchRef = useRef(menuQuery.refetch);
  menuRefetchRef.current = menuQuery.refetch;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      void menuRefetchRef.current();
      toast.success(
        languageRef.current === "ar"
          ? "عاد الاتصال بالإنترنت — جارٍ تحديث المنيو"
          : "Back online — refreshing menu",
        { id: "network-status", duration: 2400 },
      );
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Poll lightweight /version endpoint while tab is visible to notify customers of backend menu updates
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const checkVersion = async () => {
      if (cancelled || document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        const res = await fetch(`${API_URL}/public/${encodeURIComponent(slug)}/version`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { version?: string };
        const nextVersion = typeof json?.version === "string" ? json.version : null;
        if (!nextVersion) return;
        latestMenuVersionRef.current = nextVersion;
        if (loadedMenuVersionRef.current === null) {
          loadedMenuVersionRef.current = nextVersion;
        } else if (loadedMenuVersionRef.current !== nextVersion) {
          setMenuUpdateAvailable(true);
        }
      } catch {
        /* Ignore transient network errors while polling version. */
      }
    };

    void checkVersion();
    const intervalId = window.setInterval(() => {
      void checkVersion();
    }, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [slug]);

  const handleApplyMenuUpdate = useCallback(async () => {
    if (menuRefreshing) return;
    setMenuRefreshing(true);
    try {
      await menuRefetchRef.current();
      if (latestMenuVersionRef.current) {
        loadedMenuVersionRef.current = latestMenuVersionRef.current;
      }
      setMenuUpdateAvailable(false);
      toast.success(
        languageRef.current === "ar"
          ? "تم تحديث المنيو بأحدث الأصناف والأسعار"
          : "Menu updated with the latest items & prices",
        { id: "menu-updated", duration: 2600 },
      );
    } finally {
      setMenuRefreshing(false);
    }
  }, [menuRefreshing]);
  const text = getCopy(language);
  const t = useCallback((value: Parameters<typeof localize>[0]) => localize(value, language), [language]);
  const tenantPrefixRef = useRef(route.tenantPrefix);
  tenantPrefixRef.current = route.tenantPrefix;
  const productsRef = useRef<Product[]>([]);
  productsRef.current = menuQuery.data?.products ?? [];
  const categoriesRef = useRef<MenuData["categories"]>([]);
  categoriesRef.current = menuQuery.data?.categories ?? [];
  const languageRef = useRef<Language>(language);
  languageRef.current = language;
  const routeViewRef = useRef(route.view);
  routeViewRef.current = route.view;

  const selectedProduct = useMemo(() => {
    if (route.view !== "product" || !menuQuery.data) return null;
    return findProductByParam(route.productParam, menuQuery.data.products) ?? null;
  }, [route, menuQuery.data]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (route.view === "landing" || route.view === "menu") {
      setLastBaseView(route.view);
    }
  }, [route.view]);

  useEffect(() => {
    const onPopState = () => {
      inAppDepthRef.current = Math.max(0, inAppDepthRef.current - 1);
      setRoute(parseMenuRoute());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Restore focus to Cart FAB when returning from /cart back to landing, menu, or product page
  useEffect(() => {
    const prev = prevRouteViewRef.current;
    prevRouteViewRef.current = route.view;
    if (prev === "cart" && route.view !== "cart") {
      cartFabRef.current?.focus({ preventScroll: true });
    }
  }, [route.view]);

  // Sync smooth slide-in / slide-out drawer state with /cart route
  useEffect(() => {
    if (route.view === "cart") {
      setCartMounted(true);
      const raf = window.requestAnimationFrame(() => setCartOpen(true));
      return () => window.cancelAnimationFrame(raf);
    }
    setCartOpen(false);
    const timer = window.setTimeout(() => setCartMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [route.view]);

  // Normalize legacy ?product=<slug> links to clean /product/<slug> route without altering the underlying menu category
  useEffect(() => {
    if (route.view !== "product" || !selectedProduct || !menuQuery.data) return;
    const canonicalPath = buildProductPath(getProductSlug(selectedProduct, menuQuery.data.products), route.tenantPrefix);
    try {
      if (window.location.pathname !== canonicalPath || window.location.search.includes("product=")) {
        window.history.replaceState({ menuRoute: "product" }, "", canonicalPath);
      }
    } catch {
      /* Ignore history errors in restricted environments. */
    }
  }, [route, selectedProduct, menuQuery.data]);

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
    const freshTimer = window.setTimeout(() => {
      setPwaFreshTimedOut(true);
    }, 1600);
    const safetyTimer = window.setTimeout(() => {
      pwaDismissedRef.current = true;
      dismissPwaSplash(document);
    }, 4000);
    return () => {
      window.clearTimeout(freshTimer);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (!isPwaRef.current || pwaDismissedRef.current) return;
    if (menuQuery.isLoading && !menuQuery.data) return;

    const hasOffers = Boolean(menuQuery.data?.offers?.length);
    if (hasOffers) {
      void import("./components/OffersBanner").catch(() => undefined);
    }

    // On repeat PWA opens with cached placeholderData, wait briefly for fresh data
    // so offer banners / closed status bars / updated items settle behind the splash.
    if (menuQuery.isPlaceholderData && !pwaFreshTimedOut) return;

    // Wait for OffersBanner lazy chunk + Swiper to actually mount in the DOM before revealing.
    if (hasOffers && !offersReady && !pwaFreshTimedOut) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let timer = 0;
    let fontsTimer = 0;
    const elapsed = Date.now() - pwaMountedAtRef.current;
    const remaining = Math.max(0, 450 - elapsed);
    const minWait = new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, remaining);
    });
    const fontsReady =
      typeof document !== "undefined" && "fonts" in document && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.then(() => undefined).catch(() => undefined),
            new Promise<void>((resolve) => {
              fontsTimer = window.setTimeout(resolve, 1400);
            }),
          ])
        : Promise.resolve();

    void Promise.all([minWait, fontsReady]).then(() => {
      if (cancelled || pwaDismissedRef.current) return;
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (cancelled || pwaDismissedRef.current) return;
          pwaDismissedRef.current = true;
          dismissPwaSplash(document);
        });
      });
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(fontsTimer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [menuQuery.isLoading, menuQuery.data, menuQuery.isPlaceholderData, offersReady, pwaFreshTimedOut]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  useEffect(() => { localStorage.setItem("menu-view-mode", viewMode); }, [viewMode]);

  useEffect(() => { writeCart(cart); }, [cart]);
  useEffect(() => { writeFavorites(slug, favoriteIds); }, [slug, favoriteIds]);

  useEffect(() => {
    if (menuQuery.data && !menuViewRecorded.current) {
      menuViewRecorded.current = true;
      void recordMenuEvent("menu_view", language);
    }
  }, [menuQuery.data, language]);

  const workingHoursConfig = menuQuery.data?.tenant.workingHours;
  const workingHoursStatus = useMemo(
    () => evaluateWorkingHours(workingHoursConfig, new Date()),
    [workingHoursConfig, workingHoursTick],
  );
  const workingHoursSigRef = useRef("");
  workingHoursSigRef.current = `${workingHoursStatus.enabled}|${workingHoursStatus.isOpen}|${workingHoursStatus.opensToday}|${workingHoursStatus.opensTomorrow}|${workingHoursStatus.nextOpenDay}|${workingHoursStatus.openTime}|${workingHoursStatus.closeTime}`;

  useEffect(() => {
    if (!workingHoursConfig?.enabled) return;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const next = evaluateWorkingHours(workingHoursConfig, new Date());
      const nextSig = `${next.enabled}|${next.isOpen}|${next.opensToday}|${next.opensTomorrow}|${next.nextOpenDay}|${next.openTime}|${next.closeTime}`;
      if (nextSig !== workingHoursSigRef.current) {
        setWorkingHoursTick((tick) => tick + 1);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [workingHoursConfig]);

  const pushRoute = useCallback((nextRoute: MenuRoute, nextPath: string) => {
    try {
      if (window.location.pathname !== nextPath || window.location.search) {
        window.history.pushState({ menuRoute: nextRoute.view }, "", nextPath);
        inAppDepthRef.current += 1;
      }
    } catch {
      /* Ignore history errors in restricted environments. */
    }
    setRoute(nextRoute);
  }, []);

  const navigateToLanding = useCallback(() => {
    const prefix = tenantPrefixRef.current;
    const targetPath = buildLandingPath(prefix);
    pushRoute({ view: "landing", tenantPrefix: prefix }, targetPath);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [pushRoute]);

  const navigateToFeedback = useCallback(() => {
    const scrollNow = () => {
      const el = document.getElementById("feedback");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return true;
      }
      return false;
    };
    if (route.view === "landing" && scrollNow()) {
      return;
    }
    setPendingScrollToFeedback(true);
    if (route.view !== "landing") {
      navigateToLanding();
    }
  }, [route.view, navigateToLanding]);

  useEffect(() => {
    if (!pendingScrollToFeedback || route.view !== "landing") return;
    let attempts = 0;
    let timerId = 0;
    const tryScroll = () => {
      const el = document.getElementById("feedback");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        setPendingScrollToFeedback(false);
        return;
      }
      attempts += 1;
      if (attempts < 15) {
        timerId = window.setTimeout(tryScroll, 120);
      } else {
        setPendingScrollToFeedback(false);
      }
    };
    timerId = window.setTimeout(tryScroll, 80);
    return () => window.clearTimeout(timerId);
  }, [pendingScrollToFeedback, route.view]);

  const navigateToMenu = useCallback((categoryId?: string, subcategoryId?: string) => {
    if (typeof categoryId === "string") {
      setSelectedCategoryId(categoryId);
      setSelectedSubcategoryId(subcategoryId || "");
      setSearch("");
    }
    const prefix = tenantPrefixRef.current;
    const basePath = buildMenuPath(prefix);
    const params = new URLSearchParams();
    const allCats = categoriesRef.current;
    if (categoryId && categoryId !== ALL_CATEGORY_ID) {
      const matchedCat = findCategoryByParam(categoryId, allCats);
      if (matchedCat) params.set("cat", getCategorySlug(matchedCat, allCats));
    }
    if (subcategoryId) {
      const matchedSub = findCategoryByParam(subcategoryId, allCats);
      if (matchedSub) params.set("sub", getCategorySlug(matchedSub, allCats));
    }
    const nextPath = params.toString() ? `${basePath}?${params.toString()}` : basePath;
    pushRoute({ view: "menu", tenantPrefix: prefix }, nextPath);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [pushRoute]);

  const goBack = useCallback(() => {
    if (inAppDepthRef.current > 0) {
      window.history.back();
      return;
    }
    navigateToMenu();
  }, [navigateToMenu]);

  const refetchMenu = menuQuery.refetch;
  const openCart = useCallback(() => {
    toast.dismiss("cart-action");
    void refetchMenu();
    if (routeViewRef.current === "cart") return;
    const prefix = tenantPrefixRef.current;
    pushRoute({ view: "cart", tenantPrefix: prefix }, buildCartPath(prefix));
  }, [pushRoute, refetchMenu]);

  const openProduct = useCallback((product: Product) => {
    const productSlug = getProductSlug(product, productsRef.current);
    const prefix = tenantPrefixRef.current;
    pushRoute(
      { view: "product", productParam: productSlug, tenantPrefix: prefix },
      buildProductPath(productSlug, prefix),
    );
    if (typeof window !== "undefined" && window.matchMedia?.("(min-width: 768px)").matches) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    void recordMenuEvent("product_view", languageRef.current, product._id);
  }, [pushRoute]);

  const replaceProductInModal = useCallback((product: Product) => {
    const productSlug = getProductSlug(product, productsRef.current);
    const prefix = tenantPrefixRef.current;
    const nextPath = buildProductPath(productSlug, prefix);
    try {
      window.history.replaceState({ menuRoute: "product" }, "", nextPath);
    } catch {
      /* Ignore history errors in restricted environments. */
    }
    setRoute({ view: "product", productParam: productSlug, tenantPrefix: prefix });
    void recordMenuEvent("product_view", languageRef.current, product._id);
  }, []);

  const toggleFavorite = useCallback((productId: string) => {
    setFavoriteIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [productId, ...current],
    );
  }, []);

  const addToCart = useCallback((line: CartLine) => {
    const curLang = languageRef.current;
    try {
      setCart((current) => addProductToCart(current, line));
      void recordMenuEvent("add_to_cart", curLang, line.productId);
      const itemTitle = localize(line.productName, curLang) || (curLang === "ar" ? "الصنف" : "Item");
      toast.success(
        curLang === "ar"
          ? `تمت إضافة ${itemTitle} إلى السلة`
          : `Added ${itemTitle} to your cart`,
        {
          id: "cart-action",
          action: {
            label: curLang === "ar" ? "عرض السلة" : "View cart",
            onClick: openCart,
          },
        },
      );
    } catch {
      const msg = curLang === "ar" ? "السلة ممتلئة. احذف بعض الأصناف قبل الإضافة." : "Your cart is full. Remove some items before adding more.";
      setOfferError(msg);
      toast.error(msg);
    }
  }, [openCart]);

  const chooseOffer = useCallback((offer: Offer) => {
    const curLang = languageRef.current;
    try {
      setCart((current) => addOfferToCart(current, offer));
      setOfferError("");
      const offerTitle = localize(offer.title, curLang) || (curLang === "ar" ? "العرض" : "Offer");
      toast.success(
        curLang === "ar"
          ? `تمت إضافة ${offerTitle} إلى السلة`
          : `Added ${offerTitle} to your cart`,
        {
          id: "cart-action",
          action: {
            label: curLang === "ar" ? "عرض السلة" : "View cart",
            onClick: openCart,
          },
        },
      );
      for (const item of offer.items) void recordMenuEvent("add_to_cart", curLang, item.productId);
    } catch {
      const msg = curLang === "ar" ? "السلة ممتلئة. احذف بعض الأصناف قبل إضافة العرض." : "Your cart is full. Remove some items before adding this offer.";
      setOfferError(msg);
      toast.error(msg);
    }
  }, [openCart]);

  const changeOfferQty = useCallback((offer: Offer, nextQty: number) => {
    setCart((current) => {
      const target = current.find((line) => isPackedOfferLine(line) && line.offerId === offer._id);
      if (!target) return current;
      if (nextQty <= 0) return removeCartLine(current, target.id);
      return updateOfferQuantity(current, target.id, nextQty);
    });
  }, []);

  const categoriesById = useMemo(
    () => new Map((menuQuery.data?.categories ?? []).map((category) => [category._id, category])),
    [menuQuery.data],
  );
  const categoryGroups = useMemo<CategoryGroupMeta[]>(() => {
    const allCategories = menuQuery.data?.categories ?? [];
    const allProducts = menuQuery.data?.products ?? [];
    const byId = new Map(allCategories.map((c) => [c._id, c]));
    const countByCat = new Map<string, number>();
    const thumbByCat = new Map<string, string>();
    for (const product of allProducts) {
      countByCat.set(product.categoryId, (countByCat.get(product.categoryId) ?? 0) + 1);
      if (product.image && !thumbByCat.has(product.categoryId)) {
        thumbByCat.set(product.categoryId, product.image);
      }
    }
    const childrenByParent = new Map<string, typeof allCategories>();
    const topLevel: typeof allCategories = [];
    for (const cat of allCategories) {
      if (cat.parentId && byId.has(cat.parentId) && cat.parentId !== cat._id) {
        const list = childrenByParent.get(cat.parentId) ?? [];
        list.push(cat);
        childrenByParent.set(cat.parentId, list);
      } else {
        topLevel.push(cat);
      }
    }
    return topLevel
      .map((parent) => {
        const subs = (childrenByParent.get(parent._id) ?? [])
          .map((sub) => ({
            category: sub,
            count: countByCat.get(sub._id) ?? 0,
          }))
          .filter((sub) => sub.count > 0);
        const totalCount =
          (countByCat.get(parent._id) ?? 0) + subs.reduce((sum, s) => sum + s.count, 0);
        const thumbnail =
          thumbByCat.get(parent._id) ||
          subs.map((s) => thumbByCat.get(s.category._id)).find(Boolean);
        return {
          category: parent,
          subcategories: subs,
          count: totalCount,
          thumbnail,
        };
      })
      .filter((group) => group.count > 0);
  }, [menuQuery.data]);

  const resolvedCategoryId = useMemo(() => {
    if (!selectedCategoryId) return "";
    if (selectedCategoryId === ALL_CATEGORY_ID) return ALL_CATEGORY_ID;
    const cats = menuQuery.data?.categories ?? [];
    if (!cats.length) return selectedCategoryId;
    return findCategoryByParam(selectedCategoryId, cats)?._id || "";
  }, [selectedCategoryId, menuQuery.data]);
  const activeCategoryId =
    resolvedCategoryId ||
    (categoryGroups.length > 1
      ? ALL_CATEGORY_ID
      : categoryGroups[0]?.category._id || menuQuery.data?.categories[0]?._id || "");
  const activeGroup = useMemo(
    () => categoryGroups.find((g) => g.category._id === activeCategoryId),
    [categoryGroups, activeCategoryId],
  );
  const effectiveSubcategoryId = useMemo(() => {
    if (!selectedSubcategoryId || !activeGroup) return "";
    return (
      findCategoryByParam(
        selectedSubcategoryId,
        activeGroup.subcategories.map((s) => s.category),
      )?._id || ""
    );
  }, [selectedSubcategoryId, activeGroup]);
  const allowedCategoryIds = useMemo(() => {
    if (activeCategoryId === ALL_CATEGORY_ID) return undefined;
    if (effectiveSubcategoryId) return new Set([effectiveSubcategoryId]);
    if (activeGroup && activeGroup.subcategories.length > 0) {
      return new Set([activeGroup.category._id, ...activeGroup.subcategories.map((s) => s.category._id)]);
    }
    return undefined;
  }, [activeCategoryId, effectiveSubcategoryId, activeGroup]);
  const selectedCategory =
    activeCategoryId === ALL_CATEGORY_ID
      ? undefined
      : categoriesById.get(effectiveSubcategoryId || activeCategoryId);

  useEffect(() => {
    if (!menuQuery.data) return;
    applyDynamicSeo({
      data: menuQuery.data,
      language,
      selectedCategory,
      selectedProduct,
      routeView: route.view,
    });
  }, [menuQuery.data, language, selectedCategory, selectedProduct, route.view]);

  // Reflect menu category, search & filters in URL query params using readable slugs (never raw IDs)
  useEffect(() => {
    if (route.view !== "menu" || !menuQuery.data) return;
    const params = new URLSearchParams();
    const allCats = menuQuery.data.categories;
    if (resolvedCategoryId && resolvedCategoryId !== ALL_CATEGORY_ID) {
      const cat = categoriesById.get(resolvedCategoryId);
      if (cat) params.set("cat", getCategorySlug(cat, allCats));
    }
    if (effectiveSubcategoryId) {
      const sub = categoriesById.get(effectiveSubcategoryId);
      if (sub) params.set("sub", getCategorySlug(sub, allCats));
    }
    if (deferredSearch.trim()) {
      params.set("q", deferredSearch.trim());
    }
    if (availableOnly) params.set("avail", "1");
    if (discountedOnly) params.set("sale", "1");
    if (featuredOnly) params.set("feat", "1");
    if (favoritesOnly) params.set("fav", "1");
    if (smartBadgeFilter !== "all") params.set("badge", smartBadgeFilter);
    if (salesUnitFilter !== "all") params.set("unit", salesUnitFilter);
    if (sortBy !== "default") params.set("sort", sortBy);

    const qs = params.toString();
    const basePath = buildMenuPath(route.tenantPrefix);
    const nextUrl = qs ? `${basePath}?${qs}` : basePath;
    try {
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState(window.history.state, "", nextUrl);
      }
    } catch {
      /* Ignore history errors in restricted environments. */
    }
  }, [
    route.view,
    route.tenantPrefix,
    menuQuery.data,
    categoriesById,
    resolvedCategoryId,
    effectiveSubcategoryId,
    deferredSearch,
    availableOnly,
    discountedOnly,
    featuredOnly,
    favoritesOnly,
    smartBadgeFilter,
    salesUnitFilter,
    sortBy,
  ]);
  const searching = Boolean(search.trim());
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const activeFavoriteCount = useMemo(
    () => (menuQuery.data?.products ?? []).filter((p) => favoriteSet.has(p._id)).length,
    [menuQuery.data, favoriteSet],
  );
  const offerCartQtyById = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      if (!isPackedOfferLine(line) || !line.offerId) continue;
      map.set(line.offerId, (map.get(line.offerId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart]);
  const hasAnyFilter = availableOnly || discountedOnly || featuredOnly || favoritesOnly || smartBadgeFilter !== "all" || salesUnitFilter !== "all";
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
      filterProducts(menuQuery.data?.products ?? [], activeCategoryId, deferredSearch, {
        availableOnly,
        discountedOnly,
        featuredOnly,
        favoritesOnly,
        favoriteIds: favoriteSet,
        allowedCategoryIds,
        smartBadge: showSmartBadges ? smartBadgeFilter : "all",
        salesUnit: salesUnitFilter,
        sortBy,
        language,
      }),
    [menuQuery.data, deferredSearch, activeCategoryId, availableOnly, discountedOnly, featuredOnly, favoritesOnly, favoriteSet, allowedCategoryIds, smartBadgeFilter, showSmartBadges, salesUnitFilter, sortBy, language],
  );
  const showcaseSections = useMemo(() => {
    const allProducts = menuQuery.data?.products ?? [];
    return categoryGroups
      .map((group) => {
        const ids = new Set([group.category._id, ...group.subcategories.map((s) => s.category._id)]);
        const groupProducts = allProducts.filter((p) => ids.has(p.categoryId));
        if (!groupProducts.length) return null;
        // Prioritize featured available items for the curated shelf preview
        const ranked = [...groupProducts].sort((a, b) => {
          if (a.available !== b.available) return a.available ? -1 : 1;
          if (a.featured !== b.featured) return a.featured ? -1 : 1;
          return 0;
        });
        return {
          group,
          preview: ranked.slice(0, 6),
          total: groupProducts.length,
        };
      })
      .filter((section): section is NonNullable<typeof section> => section !== null);
  }, [categoryGroups, menuQuery.data]);
  const liveCartTotal = useMemo(
    () => cartTotal(cart, menuQuery.data?.products ?? [], menuQuery.data?.offers ?? []),
    [cart, menuQuery.data],
  );
  const totalCartItems = useMemo(
    () => cartItemCount(cart, menuQuery.data?.products ?? []),
    [cart, menuQuery.data],
  );
  useEffect(() => {
    const prev = prevCartCountRef.current;
    prevCartCountRef.current = totalCartItems;
    if (prev !== null && totalCartItems > prev) {
      setCartBump(true);
      const timer = window.setTimeout(() => setCartBump(false), 400);
      return () => window.clearTimeout(timer);
    }
  }, [totalCartItems]);
  const branding = menuQuery.data?.branding;
  const derivedColorTokens = useMemo(
    () =>
      deriveThemeColorTokens({
        primaryColor: branding?.primaryColor,
        secondaryColor: branding?.secondaryColor,
        backgroundColor: branding?.backgroundColor,
      }),
    [branding?.primaryColor, branding?.secondaryColor, branding?.backgroundColor],
  );
  const themeStyles = useMemo(
    () => ({
      ...derivedColorTokens,
      "--font-ar": branding?.arabicFont || "Cairo",
      "--font-en": branding?.englishFont || "Plus Jakarta Sans",
    } as React.CSSProperties),
    [derivedColorTokens, branding?.arabicFont, branding?.englishFont],
  );
  // Sync dynamic branding tokens to :root so portaled modals, drawers, and toasts inherit them
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    for (const [key, value] of Object.entries(derivedColorTokens)) {
      root.style.setProperty(key, value);
    }
    root.style.setProperty("--font-ar", branding?.arabicFont || "Cairo");
    root.style.setProperty("--font-en", branding?.englishFont || "Plus Jakarta Sans");
  }, [derivedColorTokens, branding?.arabicFont, branding?.englishFont]);

  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute(
        "content",
        theme === "dark" ? derivedColorTokens["--dark-page"] : derivedColorTokens["--brand"],
      );
    }
  }, [theme, derivedColorTokens]);

  const productNotFoundOpen = Boolean(menuQuery.data && route.view === "product" && !selectedProduct);
  useFocusTrap(productNotFoundOpen, notFoundModalRef);
  useEffect(() => {
    if (!productNotFoundOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") navigateToMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [productNotFoundOpen, navigateToMenu]);
  const recommendedProducts = useMemo(() => {
    if (!selectedProduct || !menuQuery.data) return [];
    return getRecommendedProducts(selectedProduct, menuQuery.data.products, menuQuery.data.categories, 4);
  }, [selectedProduct, menuQuery.data]);

  const activeFilterCount =
    (availableOnly ? 1 : 0) +
    (discountedOnly ? 1 : 0) +
    (featuredOnly ? 1 : 0) +
    (favoritesOnly ? 1 : 0) +
    (smartBadgeFilter !== "all" ? 1 : 0) +
    (salesUnitFilter !== "all" ? 1 : 0) +
    (sortBy !== "default" ? 1 : 0);

  const resetPopupFilters = () => {
    setAvailableOnly(false);
    setDiscountedOnly(false);
    setFeaturedOnly(false);
    setFavoritesOnly(false);
    setSmartBadgeFilter("all");
    setSalesUnitFilter("all");
    setSortBy("default");
  };

  const resetMenuFilters = () => {
    resetPopupFilters();
    setSearch("");
  };

  const handleShareMenu = useCallback(async () => {
    const shareUrl = window.location.href;
    const shareTitle = menuQuery.data ? localize(menuQuery.data.branding.businessName, language) : "";
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        toast.success(language === "ar" ? "تم نسخ رابط المنيو للمشاركة" : "Menu link copied to share");
      }
    } catch {
      /* Ignore user-cancelled share sheets. */
    }
  }, [menuQuery.data, language]);

  // Auto-start the interactive spotlight tour once on first visit to /menu
  useEffect(() => {
    if (
      tourAutoStartedRef.current ||
      route.view !== "menu" ||
      !menuQuery.data ||
      filterModalOpen ||
      cartOpen ||
      hasCompletedMenuTour()
    ) {
      return;
    }
    tourAutoStartedRef.current = true;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [route.view, menuQuery.data, filterModalOpen, cartOpen]);

  const handleTourStepChange = useCallback((stepId: string | null) => {
    if (stepId === "share-product") {
      const sample =
        showcaseSections[0]?.preview[0] ??
        visibleProducts[0] ??
        menuQuery.data?.products[0] ??
        null;
      setTourPreviewProduct(sample);
    } else {
      setTourPreviewProduct(null);
    }
  }, [showcaseSections, visibleProducts, menuQuery.data]);

  if (menuQuery.isLoading && !menuQuery.data) {
    return (
      <MenuSkeleton
        theme={theme}
        language={language}
        viewMode={viewMode}
        routeView={route.view}
        cartCount={totalCartItems}
        onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
        onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
        onChangeViewMode={setViewMode}
        onGoLanding={navigateToLanding}
        onGoMenu={navigateToMenu}
        onOpenCart={openCart}
      />
    );
  }
  if (!menuQuery.data) {
    const isNotFound = menuQuery.error instanceof MenuFetchError && menuQuery.error.status === 404;
    if (isNotFound) {
      return (
        <main className="center" dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme}>
          <div className="menu-error-card" role="alert">
            <img src="/logo.png" alt="" width={96} height={96} />
            <span className="menu-error-code">404</span>
            <h1>{language === "ar" ? "الصفحة غير موجودة" : "Page Not Found"}</h1>
            <p>
              {language === "ar"
                ? "الرابط الذي تحاول فتحه غير موجود أو قد يكون غير صحيح."
                : "The page you’re looking for doesn’t exist or the link may be incorrect."}
            </p>
            <div className="menu-error-actions">
              <a className="menu-error-primary" href="/">
                {language === "ar" ? "العودة للرئيسية" : "Back to Home"}
              </a>
              <a className="menu-error-secondary" href="/menu">
                {language === "ar" ? "تصفح المنيو" : "Browse Menu"}
              </a>
            </div>
          </div>
        </main>
      );
    }
    return (
      <main className="center" dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme}>
        <div className="menu-error-card" role="alert">
          <img src="/logo.png" alt="" width={96} height={96} />
          <h1>{text.loadingError}</h1>
          <p>
            {language === "ar"
              ? "تعذر الاتصال بالخادم حاليًا. تحقق من اتصال الإنترنت ثم أعد المحاولة."
              : "We couldn’t reach the menu right now. Check your connection and try again."}
          </p>
          <button type="button" onClick={() => menuQuery.refetch()}>
            <RotateCcw aria-hidden="true" />
            <span>{text.retry}</span>
          </button>
        </div>
      </main>
    );
  }

  const data = menuQuery.data;
  const closedCopy = !workingHoursStatus.isOpen ? getClosedCopy(workingHoursStatus, language) : null;
  const openCopy = workingHoursStatus.enabled && workingHoursStatus.isOpen ? getOpenCopy(workingHoursStatus, language) : null;
  const hasStatusBar = Boolean(closedCopy || openCopy);
  const isShowcaseMode =
    activeCategoryId === ALL_CATEGORY_ID &&
    !searching &&
    !hasAnyFilter &&
    sortBy === "default" &&
    showcaseSections.length > 1;
  const ExploreArrow = language === "ar" ? ArrowLeft : ArrowRight;
  const landingHref = buildLandingPath(route.tenantPrefix);
  const menuHref = buildMenuPath(route.tenantPrefix);
  const showDesktopProductPage = Boolean(route.view === "product" && selectedProduct && isDesktop);
  const showMobileProductModal = Boolean(route.view === "product" && selectedProduct && !isDesktop);
  const effectiveSurface: "landing" | "menu" =
    route.view === "landing"
      ? "landing"
      : route.view === "menu"
        ? "menu"
        : lastBaseView;
  const isLandingSurface = !showDesktopProductPage && effectiveSurface === "landing";
  const showFloatingCartFab = route.view !== "cart" && !showMobileProductModal;

  const chooseCategory = (id: string, subcategoryId?: string) => {
    startTransition(() => {
      setSelectedCategoryId(id);
      setSelectedSubcategoryId(subcategoryId || "");
      setSearch("");
    });
    document.querySelector(".menu-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const activeFilterChips: Array<{ id: string; label: string; onClear: () => void }> = [];
  if (sortBy !== "default") {
    const sortLabels: Record<Exclude<ProductSort, "default">, { ar: string; en: string }> = {
      "price-asc": { ar: "الأقل سعرًا", en: "Price: Low → High" },
      "price-desc": { ar: "الأعلى سعرًا", en: "Price: High → Low" },
      featured: { ar: "المميزة أولًا", en: "Featured first" },
      "name-asc": { ar: "الاسم أ–ي", en: "Name A–Z" },
    };
    activeFilterChips.push({
      id: "sort",
      label: language === "ar" ? sortLabels[sortBy].ar : sortLabels[sortBy].en,
      onClear: () => setSortBy("default"),
    });
  }
  if (availableOnly) {
    activeFilterChips.push({
      id: "avail",
      label: language === "ar" ? "متوفر الآن" : "Available",
      onClear: () => setAvailableOnly(false),
    });
  }
  if (discountedOnly) {
    activeFilterChips.push({
      id: "sale",
      label: language === "ar" ? "خصومات" : "On sale",
      onClear: () => setDiscountedOnly(false),
    });
  }
  if (featuredOnly) {
    activeFilterChips.push({
      id: "feat",
      label: language === "ar" ? "مميز" : "Featured",
      onClear: () => setFeaturedOnly(false),
    });
  }
  if (favoritesOnly) {
    activeFilterChips.push({
      id: "fav",
      label: language === "ar" ? "المفضلة" : "Favorites",
      onClear: () => setFavoritesOnly(false),
    });
  }
  if (smartBadgeFilter !== "all") {
    const badgeLabels: Record<SmartBadgeKey, { ar: string; en: string }> = {
      most_ordered: { ar: "الأكثر طلبًا", en: "Most ordered" },
      most_viewed: { ar: "الأكثر مشاهدة", en: "Most viewed" },
      new: { ar: "جديد", en: "New" },
    };
    activeFilterChips.push({
      id: "badge",
      label: language === "ar" ? badgeLabels[smartBadgeFilter].ar : badgeLabels[smartBadgeFilter].en,
      onClear: () => setSmartBadgeFilter("all"),
    });
  }
  if (salesUnitFilter === "kg") {
    activeFilterChips.push({
      id: "unit",
      label: language === "ar" ? "بالكيلو" : "By kg",
      onClear: () => setSalesUnitFilter("all"),
    });
  }

  return (
    <div className={`menu-app layout-${viewMode} card-style-${data.branding.cardStyle || "soft"}${hasStatusBar ? " has-closed-bar" : ""}${totalCartItems > 0 ? " has-cart-items" : ""}${isLandingSurface ? " is-landing-view" : " is-menu-view"}`} dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme} style={themeStyles}>
      <a className="skip-link" href="#menu-main">
        {language === "ar" ? "تخطي إلى المحتوى" : "Skip to content"}
      </a>
      <Header
        branding={data.branding}
        language={language}
        t={t}
        theme={theme}
        closedCopy={closedCopy}
        openCopy={openCopy}
        showHero={isLandingSurface}
        activeView={showDesktopProductPage ? "product" : effectiveSurface}
        landingHref={landingHref}
        menuHref={menuHref}
        onGoLanding={navigateToLanding}
        onGoMenu={() => navigateToMenu()}
        onBrandClick={navigateToLanding}
        onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
        onToggleLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
      />
      {isOffline && (
        <div className="offline-banner" role="status" aria-live="polite">
          <WifiOff aria-hidden="true" />
          <span>{text.offlineBanner}</span>
        </div>
      )}
      {menuUpdateAvailable && !isOffline && (
        <div className="menu-update-banner" role="status" aria-live="polite">
          <RefreshCw className={menuRefreshing ? "btn-spinner" : ""} aria-hidden="true" />
          <span>
            {language === "ar"
              ? "تم تحديث المنيو والأسعار"
              : "Menu & prices were updated"}
          </span>
          <button
            type="button"
            className="menu-update-btn"
            onClick={() => { void handleApplyMenuUpdate(); }}
            disabled={menuRefreshing}
          >
            {menuRefreshing
              ? (language === "ar" ? "جارٍ التحديث…" : "Updating…")
              : (language === "ar" ? "تحديث الآن" : "Reload")}
          </button>
          <button
            type="button"
            className="menu-update-close"
            onClick={() => setMenuUpdateAvailable(false)}
            aria-label={text.close}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}
      <main id="menu-main" className={`shell${showDesktopProductPage ? " menu-subpage-shell" : ""}`} tabIndex={-1}>
        {showDesktopProductPage && selectedProduct ? (
          <ProductModal
            key={selectedProduct._id}
            asPage
            product={selectedProduct}
            productSlug={getProductSlug(selectedProduct, data.products)}
            showImage={data.branding.showProductImages}
            categoryName={categoriesById.get(selectedProduct.categoryId)?.name}
            orderingWhatsapp={data.tenant.orderingWhatsapp}
            isFavorite={favoriteSet.has(selectedProduct._id)}
            onToggleFavorite={() => toggleFavorite(selectedProduct._id)}
            recommendedProducts={recommendedProducts}
            categoriesById={categoriesById}
            showSmartBadges={showSmartBadges}
            favoriteSet={favoriteSet}
            onToggleFavoriteId={toggleFavorite}
            onSelectProduct={openProduct}
            language={language}
            t={t}
            onClose={goBack}
            onAdd={addToCart}
          />
        ) : isLandingSurface ? (
          <LandingPage
            data={data}
            categoryGroups={categoryGroups}
            categoriesById={categoriesById}
            language={language}
            t={t}
            menuHref={menuHref}
            showSmartBadges={showSmartBadges}
            favoriteSet={favoriteSet}
            offerCartQtyById={offerCartQtyById}
            offerError={offerError}
            onOffersReady={markOffersReady}
            onChooseOffer={chooseOffer}
            onChangeOfferQty={changeOfferQty}
            onGoMenu={navigateToMenu}
            onToggleFavorite={toggleFavorite}
            onOpenProduct={openProduct}
          />
        ) : (
          <div className="menu-layout menu-page-layout">
            <CategorySidebar
              groups={categoryGroups}
              totalProducts={data.products.length}
              selectedId={activeCategoryId}
              activeSubcategoryId={effectiveSubcategoryId}
              showImages={data.branding.showProductImages}
              language={language}
              t={t}
              onSelect={chooseCategory}
            />
            <section className="menu-content" aria-live="polite">
              <div className="menu-command-bar" data-tour="search-filters">
                <div className="search-box">
                  <Search aria-hidden="true" />
                  <input
                    aria-label={text.search}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={text.search}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label={language === "ar" ? "مسح البحث" : "Clear search"}
                    >
                      <X aria-hidden="true" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className={`menu-filter-trigger${activeFilterCount > 0 ? " has-active" : ""}`}
                  aria-haspopup="dialog"
                  aria-expanded={filterModalOpen}
                  aria-label={
                    activeFilterCount > 0
                      ? (language === "ar" ? `فلترة وترتيب (${activeFilterCount} مفعّل)` : `Filter & sort (${activeFilterCount} active)`)
                      : (language === "ar" ? "فلترة وترتيب المنتجات" : "Filter & sort products")
                  }
                  onClick={() => setFilterModalOpen(true)}
                >
                  <SlidersHorizontal aria-hidden="true" />
                  <span>{language === "ar" ? "فلترة" : "Filter"}</span>
                  {activeFilterCount > 0 && <b className="menu-filter-badge">{activeFilterCount}</b>}
                </button>
              </div>

              {activeFilterChips.length > 0 && (
                <div className="active-filters-bar" role="region" aria-label={language === "ar" ? "الفلاتر المفعّلة" : "Active filters"}>
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className="active-filter-pill"
                      onClick={chip.onClear}
                      aria-label={language === "ar" ? `إزالة فلتر ${chip.label}` : `Remove ${chip.label} filter`}
                    >
                      <span>{chip.label}</span>
                      <X aria-hidden="true" />
                    </button>
                  ))}
                  {activeFilterChips.length > 1 && (
                    <button type="button" className="active-filter-clear-all" onClick={resetPopupFilters}>
                      {language === "ar" ? "مسح الكل" : "Clear all"}
                    </button>
                  )}
                </div>
              )}

              <div className="category-heading">
                <div>
                  <span>
                    {searching
                      ? text.searchAcrossCategories
                      : activeCategoryId === ALL_CATEGORY_ID
                        ? (language === "ar" ? "جولة سريعة على جميع أقسام المنيو" : "A curated tour across all menu categories")
                        : t(selectedCategory?.description)}
                  </span>
                  <h2>
                    {searching
                      ? text.searchResults
                      : activeCategoryId === ALL_CATEGORY_ID
                        ? (language === "ar" ? "كل الأصناف" : "All Menu")
                        : t(activeGroup?.category.name ?? selectedCategory?.name)}
                  </h2>
                </div>
                <div className="category-heading-actions">
                  <button
                    type="button"
                    className="menu-utility-btn"
                    data-tour="share"
                    aria-label={language === "ar" ? "مشاركة رابط المنيو" : "Share menu link"}
                    title={language === "ar" ? "مشاركة المنيو" : "Share menu"}
                    onClick={() => { void handleShareMenu(); }}
                  >
                    <Share2 aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="menu-utility-btn"
                    aria-label={language === "ar" ? "جولة سريعة في مميزات المنيو" : "Quick menu guide"}
                    title={language === "ar" ? "جولة سريعة" : "Quick guide"}
                    onClick={() => setTourOpen(true)}
                  >
                    <HelpCircle aria-hidden="true" />
                  </button>
                  <div className="view-toggle" data-tour="view-toggle" role="group" aria-label={language === "ar" ? "طريقة عرض المنتجات" : "Product view mode"}>
                    <button
                      type="button"
                      className={viewMode === "grid" ? "active" : ""}
                      aria-pressed={viewMode === "grid"}
                      aria-label={language === "ar" ? "عرض شبكي" : "Grid view"}
                      title={language === "ar" ? "عرض شبكي" : "Grid view"}
                      onClick={() => startTransition(() => setViewMode("grid"))}
                    >
                      <Grip aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={viewMode === "list" ? "active" : ""}
                      aria-pressed={viewMode === "list"}
                      aria-label={language === "ar" ? "عرض قائمة" : "List view"}
                      title={language === "ar" ? "عرض قائمة" : "List view"}
                      onClick={() => startTransition(() => setViewMode("list"))}
                    >
                      <ListIcon aria-hidden="true" />
                    </button>
                  </div>
                  <b>{visibleProducts.length}</b>
                </div>
              </div>

              {!searching && activeGroup && activeGroup.subcategories.length > 0 && (
                <div
                  className="subcategory-bar"
                  role="tablist"
                  aria-label={language === "ar" ? "الأقسام الفرعية" : "Subcategories"}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!effectiveSubcategoryId}
                    className={!effectiveSubcategoryId ? "active" : ""}
                    onClick={() => startTransition(() => setSelectedSubcategoryId(""))}
                  >
                    <span>{language === "ar" ? "الكل" : "All"}</span>
                    <small>{activeGroup.count}</small>
                  </button>
                  {activeGroup.subcategories.map((sub) => {
                    const subActive = effectiveSubcategoryId === sub.category._id;
                    return (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={subActive}
                        key={sub.category._id}
                        className={subActive ? "active" : ""}
                        onClick={() => startTransition(() => setSelectedSubcategoryId(sub.category._id))}
                      >
                        <span>{t(sub.category.name)}</span>
                        <small>{sub.count}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              {isShowcaseMode ? (
                <div className="all-showcase menu-grid-swap" key="showcase">
                  {showcaseSections.map(({ group, preview, total }) => {
                    const remainingCount = Math.max(0, total - preview.length);
                    return (
                      <section className="showcase-section" key={group.category._id}>
                        <div className="showcase-section-head">
                          <div className="showcase-section-title">
                            <h3>{t(group.category.name)}</h3>
                            <span className="showcase-count">{total}</span>
                          </div>
                          <button
                            type="button"
                            className="showcase-explore-btn"
                            onClick={() => chooseCategory(group.category._id)}
                          >
                            <span>{language === "ar" ? "عرض القسم" : "Explore"}</span>
                            <ExploreArrow aria-hidden="true" />
                          </button>
                        </div>
                        <div className="product-grid">
                          {preview.map((product, index) => (
                            <ProductCard
                              key={product._id}
                              product={product}
                              index={index}
                              language={language}
                              t={t}
                              showImage={data.branding.showProductImages}
                              showSmartBadges={showSmartBadges}
                              isFavorite={favoriteSet.has(product._id)}
                              onToggleFavorite={toggleFavorite}
                              onOpen={openProduct}
                            />
                          ))}
                        </div>
                        {remainingCount > 0 && (
                          <button
                            type="button"
                            className="showcase-more-btn"
                            onClick={() => chooseCategory(group.category._id)}
                          >
                            <span>
                              {language === "ar"
                                ? `عرض باقي ${t(group.category.name)} (+${remainingCount})`
                                : `See ${remainingCount} more in ${t(group.category.name)}`}
                            </span>
                            <ExploreArrow aria-hidden="true" />
                          </button>
                        )}
                      </section>
                    );
                  })}
                </div>
              ) : visibleProducts.length ? (
                <div className="product-grid menu-grid-swap" key={`${activeCategoryId}:${effectiveSubcategoryId}:${sortBy}`}>{visibleProducts.map((product, index) => (
                  <ProductCard
                    key={product._id}
                    product={product}
                    index={index}
                    language={language}
                    t={t}
                    categoryName={searching || favoritesOnly || activeCategoryId === ALL_CATEGORY_ID ? categoriesById.get(product.categoryId)?.name : undefined}
                    showImage={data.branding.showProductImages}
                    showSmartBadges={showSmartBadges}
                    isFavorite={favoriteSet.has(product._id)}
                    onToggleFavorite={toggleFavorite}
                    onOpen={openProduct}
                  />
                ))}</div>
              ) : (
                <div className="empty-state">
                  <span className="empty-state-icon" aria-hidden="true"><Search /></span>
                  <h3>{search || hasAnyFilter ? text.noMatches : text.noItems}</h3>
                  <p className="empty-state-hint">
                    {search.trim()
                      ? (language === "ar"
                        ? `لم نعثر على أصناف تطابق «${search.trim()}». جرّب كلمة أخرى أو أعد ضبط الفلاتر.`
                        : `No items matched “${search.trim()}”. Try another keyword or reset filters.`)
                      : hasAnyFilter
                        ? (language === "ar"
                          ? "لا توجد أصناف تطابق الفلاتر المحددة حاليًا."
                          : "No items match the currently selected filters.")
                        : (language === "ar"
                          ? "جرّب استكشاف قسم آخر من المنيو."
                          : "Try exploring another category from the menu.")}
                  </p>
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
        )}
      </main>
      <ScrollReveal variant="fade">
        {!isLandingSurface && data.branding.landing?.showReviews !== false && (
        <aside className="menu-feedback-invite" data-tour="feedback" aria-label={language === "ar" ? "شاركنا رأيك" : "Share your feedback"}>
          <div className="menu-feedback-invite-copy">
            <span className="menu-feedback-invite-icon" aria-hidden="true">
              <MessageSquareHeart />
            </span>
            <div>
              <strong>
                {language === "ar"
                  ? "رأيك يهمنا في تجربة المنيو!"
                  : "Have feedback on our digital menu?"}
              </strong>
              <p>
                {language === "ar"
                  ? "شاركنا تجربتك في ثوانٍ لنحسّن المنيو باستمرار."
                  : "Tell us what you think in seconds to help us improve."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="menu-feedback-invite-btn"
            onClick={navigateToFeedback}
          >
            <span>{language === "ar" ? "شارك رأيك" : "Leave feedback"}</span>
            {language === "ar" ? <ArrowLeft aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </button>
        </aside>
      )}
      <Footer
        data={data}
        language={language}
        t={t}
        onGoFeedback={data.branding.landing?.showReviews !== false ? navigateToFeedback : undefined}
      />
      </ScrollReveal>
      {filterModalOpen && (
        <FilterModal
          open={filterModalOpen}
          language={language}
          resultCount={visibleProducts.length}
          activeFilterCount={activeFilterCount}
          availableOnly={availableOnly}
          discountedOnly={discountedOnly}
          featuredOnly={featuredOnly}
          favoritesOnly={favoritesOnly}
          activeFavoriteCount={activeFavoriteCount}
          smartBadgeFilter={smartBadgeFilter}
          availableSmartBadges={availableSmartBadges}
          salesUnitFilter={salesUnitFilter}
          hasKgProducts={hasKgProducts}
          sortBy={sortBy}
          onToggleAvailable={() => startTransition(() => setAvailableOnly((cur) => !cur))}
          onToggleDiscounted={() => startTransition(() => setDiscountedOnly((cur) => !cur))}
          onToggleFeatured={() => startTransition(() => setFeaturedOnly((cur) => !cur))}
          onToggleFavorites={() => startTransition(() => setFavoritesOnly((cur) => !cur))}
          onChangeSmartBadge={(next) => startTransition(() => setSmartBadgeFilter(next))}
          onChangeSalesUnit={(next) => startTransition(() => setSalesUnitFilter(next))}
          onChangeSort={(next) => startTransition(() => setSortBy(next))}
          onReset={() => startTransition(resetPopupFilters)}
          onClose={() => setFilterModalOpen(false)}
        />
      )}
      {(showMobileProductModal && selectedProduct) || (!selectedProduct && tourPreviewProduct) ? (() => {
        const modalProduct = (showMobileProductModal && selectedProduct) ? selectedProduct : tourPreviewProduct!;
        const isTourPreview = !(showMobileProductModal && selectedProduct);
        return (
          <ProductModal
            key={modalProduct._id}
            product={modalProduct}
            tourPreview={isTourPreview}
            productSlug={getProductSlug(modalProduct, data.products)}
            showImage={data.branding.showProductImages}
            categoryName={categoriesById.get(modalProduct.categoryId)?.name}
            orderingWhatsapp={data.tenant.orderingWhatsapp}
            isFavorite={favoriteSet.has(modalProduct._id)}
            onToggleFavorite={() => toggleFavorite(modalProduct._id)}
            recommendedProducts={isTourPreview ? [] : recommendedProducts}
            onSelectProduct={isTourPreview ? () => {} : replaceProductInModal}
            language={language}
            t={t}
            onClose={isTourPreview ? () => setTourPreviewProduct(null) : goBack}
            onAdd={addToCart}
          />
        );
      })() : null}
      {route.view === "product" && !selectedProduct && (() => {
        const notFoundNode = (
          <div className="overlay" dir={language === "ar" ? "rtl" : "ltr"} onClick={() => navigateToMenu()}>
            <div
              ref={notFoundModalRef}
              tabIndex={-1}
              className="modal modal-no-image product-not-found-modal"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-not-found-title"
            >
              <div className="cart-page-empty">
                <Search aria-hidden="true" />
                <h2 id="product-not-found-title">{language === "ar" ? "المنتج غير موجود" : "Product not found"}</h2>
                <p>{language === "ar" ? "قد يكون هذا الصنف أُزيل أو تغيّر رابطه." : "This item may have been removed or its link changed."}</p>
                <button type="button" className="order-add" onClick={() => navigateToMenu()}>
                  <span>{language === "ar" ? "العودة إلى المنيو" : "Back to menu"}</span>
                </button>
              </div>
            </div>
          </div>
        );
        return typeof document !== "undefined" ? createPortal(notFoundNode, document.body) : notFoundNode;
      })()}
      <Toaster
        position="top-center"
        dir={language === "ar" ? "rtl" : "ltr"}
        theme={theme}
        richColors
        closeButton
        toastOptions={{ className: "brand-sonner-toast" }}
      />
      {showFloatingCartFab && (
        <button
          ref={cartFabRef}
          type="button"
          data-tour="cart"
          className={`cart-fab${totalCartItems > 0 ? " has-items" : ""}${cartBump ? " is-bumping" : ""}`}
          onPointerEnter={preloadCartDrawer}
          onTouchStart={preloadCartDrawer}
          onClick={openCart}
          aria-label={language === "ar" ? `السلة: ${totalCartItems} أصناف` : `Cart: ${totalCartItems} items`}
        >
          {totalCartItems > 0 ? (
            <>
              <span className="cart-fab-icon-wrap" aria-hidden="true">
                <ShoppingBag />
                <span className="cart-fab-badge">{totalCartItems}</span>
              </span>
              <span className="cart-fab-label">{language === "ar" ? "عرض السلة" : "View cart"}</span>
              <strong className="cart-fab-total">{formatMoney(liveCartTotal, language)}</strong>
            </>
          ) : (
            <>
              <ShoppingBag aria-hidden="true" />
              <span>0</span>
            </>
          )}
        </button>
      )}
      {cartMounted && (
        <Suspense fallback={null}>
          <CartDrawer
            open={cartOpen}
            lines={cart}
            products={data.products}
            offers={data.offers ?? []}
            language={language}
            t={t}
            whatsapp={data.tenant.orderingWhatsapp}
            workingHoursStatus={workingHoursStatus}
            deliverySettings={data.tenant.deliverySettings}
            showProductImages={data.branding.showProductImages}
            isOffline={isOffline}
            onChange={setCart}
            onClose={goBack}
            onOpenProduct={openProduct}
            onRefreshMenu={() => { void menuQuery.refetch(); }}
            onCheckoutClick={() => { void recordMenuEvent("checkout_click", language); }}
          />
        </Suspense>
      )}
      <MenuTour
        open={tourOpen && route.view === "menu"}
        language={language}
        theme={theme}
        hasSampleProduct={(visibleProducts.length > 0) || (data.products.length > 0)}
        onStepChange={handleTourStepChange}
        onClose={() => {
          setTourPreviewProduct(null);
          setTourOpen(false);
        }}
      />
      <ScrollToTop label={text.backToTop} />
      <PwaInstallPrompt
        language={language}
        logo={data.branding.logo}
        businessName={t(data.branding.businessName)}
      />
      {isLandingSurface && route.view === "landing" && (
        <a className="location-fab" href="#locations" aria-label={text.locations}><MapPin aria-hidden="true" /></a>
      )}
    </div>
  );
}
