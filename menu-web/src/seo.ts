import type { Category, Language, MenuData, Product } from "./types";
import { buildProductPath, getProductSlug, localize, parseMenuRoute } from "./utils";

const SCHEMA_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function toAbsoluteUrl(url: string | undefined, origin: string): string {
  if (!url) return `${origin}/products/seasonal-offers.jpg`;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${origin}${trimmed}`;
  return `${origin}/${trimmed}`;
}

export function buildMenuStructuredData(params: {
  data: MenuData;
  language: Language;
  origin: string;
  pageUrl: string;
  selectedProduct?: Product | null;
}): Record<string, unknown> {
  const { data, language, origin, pageUrl, selectedProduct } = params;
  const t = (v?: { ar: string; en: string }) => localize(v, language);

  const businessName = t(data.branding.businessName) || "حلواني وليد الطنطاوي";
  const slogan = t(data.branding.slogan);
  const heroDescription = t(data.branding.hero?.description);
  const footerTagline = t(data.branding.footer?.tagline);
  const description =
    [slogan, heroDescription || footerTagline].filter(Boolean).join(" — ") ||
    (language === "ar"
      ? "حلويات شرقية وغربية ومخبوزات طازجة ومشروبات كافيه مختارة."
      : "Fresh Egyptian sweets, pastries, bakery treats, and cafe beverages.");

  const logoUrl = toAbsoluteUrl(data.branding.logo || "/logo.png", origin);
  const sameAs = [
    data.tenant.socialLinks?.facebook,
    data.tenant.socialLinks?.instagram,
    data.tenant.socialLinks?.tiktok,
  ].filter((href): href is string => Boolean(href && /^https?:\/\//i.test(href)));

  const firstLocation = data.locations[0];
  const telephone =
    firstLocation?.phone ||
    (data.tenant.orderingWhatsapp ? `+${data.tenant.orderingWhatsapp.replace(/^\+/, "")}` : undefined);

  const wh = data.tenant.workingHours;
  const openingHoursSpecification =
    wh?.enabled && wh.days.length > 0
      ? [
          {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: wh.days.map((d) => SCHEMA_WEEKDAYS[d]).filter(Boolean),
            opens: wh.openTime,
            closes: wh.closeTime,
          },
        ]
      : undefined;

  const menuSections = data.categories.map((category) => {
    const items = data.products
      .filter((product) => product.categoryId === category._id)
      .slice(0, 40)
      .map((product) => ({
        "@type": "MenuItem",
        name: t(product.name),
        description: t(product.description) || undefined,
        image: product.image ? toAbsoluteUrl(product.image, origin) : undefined,
        offers: {
          "@type": "Offer",
          price: product.basePrice,
          priceCurrency: "EGP",
          availability: product.available
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        },
      }));

    return {
      "@type": "MenuSection",
      name: t(category.name),
      description: t(category.description) || undefined,
      hasMenuItem: items,
    };
  });

  const graph: Array<Record<string, unknown>> = [
    {
      "@type": "Bakery",
      "@id": `${origin}/#business`,
      name: businessName,
      description,
      url: origin,
      logo: logoUrl,
      image: logoUrl,
      telephone,
      priceRange: "$$",
      servesCuisine: ["Egyptian Sweets", "Patisserie", "Bakery", "Cafe", "Desserts"],
      ...(sameAs.length ? { sameAs } : {}),
      ...(firstLocation
        ? {
            address: {
              "@type": "PostalAddress",
              streetAddress: t(firstLocation.address),
              addressCountry: "EG",
            },
          }
        : {}),
      ...(openingHoursSpecification ? { openingHoursSpecification } : {}),
      hasMenu: {
        "@type": "Menu",
        name: language === "ar" ? `منيو ${businessName}` : `${businessName} Menu`,
        url: pageUrl,
        inLanguage: language === "ar" ? "ar-EG" : "en",
        hasMenuSection: menuSections,
      },
    },
  ];

  if (selectedProduct) {
    const productSlug = getProductSlug(selectedProduct, data.products);
    const tenantPrefix = typeof window !== "undefined" ? parseMenuRoute(window.location.pathname, window.location.search).tenantPrefix : "";
    const productUrl = `${origin}${buildProductPath(productSlug, tenantPrefix)}`;
    const productCategory = data.categories.find((c) => c._id === selectedProduct.categoryId);

    graph.push({
      "@type": "Product",
      name: t(selectedProduct.name),
      description: t(selectedProduct.description) || description,
      image: selectedProduct.image ? toAbsoluteUrl(selectedProduct.image, origin) : logoUrl,
      url: productUrl,
      category: productCategory ? t(productCategory.name) : undefined,
      brand: { "@type": "Brand", name: businessName },
      offers: {
        "@type": "Offer",
        url: productUrl,
        priceCurrency: "EGP",
        price: selectedProduct.basePrice,
        availability: selectedProduct.available
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      },
    });

    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: businessName, item: origin },
        ...(productCategory
          ? [{ "@type": "ListItem", position: 2, name: t(productCategory.name), item: pageUrl }]
          : []),
        {
          "@type": "ListItem",
          position: productCategory ? 3 : 2,
          name: t(selectedProduct.name),
          item: productUrl,
        },
      ],
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export function applyDynamicSeo(params: {
  data: MenuData;
  language: Language;
  selectedCategory?: Category;
  selectedProduct?: Product | null;
  routeView?: "landing" | "menu" | "product" | "cart";
}) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const { data, language, selectedCategory, selectedProduct, routeView = "landing" } = params;
  const t = (v?: { ar: string; en: string }) => localize(v, language);

  const origin = window.location.origin;
  const pathname = window.location.pathname || "/";
  const tenantPrefix = parseMenuRoute(pathname, window.location.search).tenantPrefix;
  const businessName = t(data.branding.businessName) || "حلواني وليد الطنطاوي";
  const defaultDesc =
    language === "ar"
      ? `المنيو الرقمي لـ ${businessName} — حلويات شرقية وغربية ومخبوزات طازجة ومشروبات كافيه، اطلب مباشرة عبر واتساب.`
      : `${businessName} digital menu — fresh pastries, sweets, bakery treats & cafe drinks. Order directly via WhatsApp.`;

  let title =
    routeView === "landing"
      ? (language === "ar"
        ? `${businessName} | حلويات ومخبوزات وكافيه`
        : `${businessName} | Patisserie, Bakery & Cafe`)
      : (language === "ar"
        ? `المنيو | ${businessName}`
        : `Menu | ${businessName}`);
  let description = defaultDesc;
  let image = toAbsoluteUrl(data.branding.coverImage || data.branding.logo || "/products/seasonal-offers.jpg", origin);
  let canonicalUrl = `${origin}${pathname}`;

  if (routeView === "cart") {
    title = language === "ar" ? `سلة الطلب | ${businessName}` : `Your Cart | ${businessName}`;
  } else if (selectedProduct) {
    const productName = t(selectedProduct.name);
    const productSlug = getProductSlug(selectedProduct, data.products);
    title = `${productName} | ${businessName}`;
    description = t(selectedProduct.description) || defaultDesc;
    if (selectedProduct.image) image = toAbsoluteUrl(selectedProduct.image, origin);
    canonicalUrl = `${origin}${buildProductPath(productSlug, tenantPrefix)}`;
  } else if (selectedCategory) {
    const categoryName = t(selectedCategory.name);
    if (categoryName) {
      title = `${categoryName} | ${businessName}`;
      const catDesc = t(selectedCategory.description);
      if (catDesc) description = `${catDesc} — ${defaultDesc}`;
    }
  }

  document.title = title;
  const customLogo = data.branding.logo?.trim();
  if (customLogo) {
    document.head
      .querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]')
      .forEach((link) => {
        link.href = customLogo;
      });
  }
  upsertCanonical(canonicalUrl);
  upsertMeta("name", "description", description);
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:image", image);
  upsertMeta("property", "og:url", canonicalUrl);
  upsertMeta("property", "og:site_name", businessName);
  upsertMeta("property", "og:locale", language === "ar" ? "ar_EG" : "en_US");
  upsertMeta("name", "twitter:title", title);
  upsertMeta("name", "twitter:description", description);
  upsertMeta("name", "twitter:image", image);

  const jsonLd = buildMenuStructuredData({
    data,
    language,
    origin,
    pageUrl: canonicalUrl,
    selectedProduct,
  });

  let script = document.getElementById("dynamic-seo-jsonld") as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.id = "dynamic-seo-jsonld";
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(jsonLd);
}
