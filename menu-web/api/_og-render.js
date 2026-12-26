export const DEFAULT_TENANT_SLUG = "waleed-eltantawy";
const RESERVED_ROUTE_SEGMENTS = new Set(["menu", "product", "cart"]);

export const OG_BOT_UA_REGEX =
  /(WhatsApp|facebookexternalhit|Facebot|Meta-ExternalAgent|Twitterbot|TelegramBot|Discordbot|Slackbot|LinkedInBot|Pinterestbot|SkypeUriPreview|Viber|Embedly|vkShare)/i;

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function slugifyName(name) {
  const source = (name?.en || name?.ar || "").trim().toLowerCase();
  return source
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function getProductSlug(product, allProducts = []) {
  if (product?.slug?.trim()) return product.slug.trim();
  const base = slugifyName(product?.name) || String(product?._id || "item");
  if (!allProducts.length) return base;
  let seen = 0;
  for (const item of allProducts) {
    const itemBase = item?.slug?.trim() || slugifyName(item?.name) || String(item?._id || "");
    if (itemBase === base) seen += 1;
    if (item._id === product._id) return seen > 1 ? `${base}-${seen}` : base;
  }
  return base;
}

export function findProductByParam(param, products = []) {
  const raw = String(param || "").trim();
  if (!raw) return undefined;
  let normalized = raw;
  try {
    normalized = decodeURIComponent(raw).trim();
  } catch {
    normalized = raw;
  }
  const lower = normalized.toLowerCase();
  return products.find(
    (product) =>
      String(product._id) === normalized ||
      product.slug?.toLowerCase() === lower ||
      getProductSlug(product, products).toLowerCase() === lower,
  );
}

export function getCategorySlug(category, allCategories = []) {
  const base = slugifyName(category?.name) || String(category?._id || "category");
  if (!allCategories.length) return base;
  let seen = 0;
  for (const item of allCategories) {
    const itemBase = slugifyName(item?.name) || String(item?._id || "");
    if (itemBase === base) seen += 1;
    if (item._id === category._id) return seen > 1 ? `${base}-${seen}` : base;
  }
  return base;
}

export function findCategoryByParam(param, categories = []) {
  const raw = String(param || "").trim();
  if (!raw) return undefined;
  let normalized = raw;
  try {
    normalized = decodeURIComponent(raw).trim();
  } catch {
    normalized = raw;
  }
  const lower = normalized.toLowerCase();
  return categories.find(
    (category) =>
      String(category._id) === normalized ||
      getCategorySlug(category, categories).toLowerCase() === lower,
  );
}

export function parseOgRequest(rawPathname = "/", searchParams = new URLSearchParams()) {
  const pathname = String(rawPathname || "/").startsWith("/")
    ? String(rawPathname || "/")
    : `/${rawPathname}`;
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0] || "";
  const hasTenant = Boolean(first) && !RESERVED_ROUTE_SEGMENTS.has(first.toLowerCase());
  const tenantSlug = hasTenant ? first : DEFAULT_TENANT_SLUG;
  const tenantPrefix = hasTenant ? `/${first}` : "";
  const rest = hasTenant ? segments.slice(1) : segments;

  const queryProduct = searchParams.get("product")?.trim() || "";
  const catParam = searchParams.get("cat")?.trim() || "";

  if (rest[0]?.toLowerCase() === "product" && rest[1]) {
    let productParam = rest[1];
    try {
      productParam = decodeURIComponent(rest[1]);
    } catch {
      productParam = rest[1];
    }
    return { view: "product", tenantSlug, tenantPrefix, productParam, catParam: "" };
  }

  if (queryProduct) {
    return { view: "product", tenantSlug, tenantPrefix, productParam: queryProduct, catParam: "" };
  }

  if (rest[0]?.toLowerCase() === "menu" || catParam) {
    return { view: "menu", tenantSlug, tenantPrefix, productParam: "", catParam };
  }

  return { view: "landing", tenantSlug, tenantPrefix, productParam: "", catParam: "" };
}

export function toAbsoluteUrl(url, origin) {
  const safeOrigin = String(origin || "https://walid-menu.vercel.app").replace(/\/+$/, "");
  if (!url || typeof url !== "string") return `${safeOrigin}/products/seasonal-offers.jpg`;
  const trimmed = url.trim();
  if (!trimmed) return `${safeOrigin}/products/seasonal-offers.jpg`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${safeOrigin}${trimmed}`;
  return `${safeOrigin}/${trimmed}`;
}

function formatOgPrice(product) {
  const price = Number(product?.basePrice);
  if (!Number.isFinite(price) || price <= 0) return "";
  const formatted = Number.isInteger(price) ? String(price) : price.toFixed(2);
  const unitSuffix = product?.salesUnit === "kg" ? " / كجم" : "";
  return `${formatted} ج.م.${unitSuffix}`;
}

function pickLocalized(obj) {
  return obj?.ar?.trim() || obj?.en?.trim() || "";
}

export function resolveOgMeta({ parsed, origin, data }) {
  const safeOrigin = String(origin || "https://walid-menu.vercel.app").replace(/\/+$/, "");
  const branding = data?.branding || {};
  const products = Array.isArray(data?.products) ? data.products : [];
  const categories = Array.isArray(data?.categories) ? data.categories : [];

  const businessName = pickLocalized(branding.businessName) || "حلواني وليد الطنطاوي";
  const slogan = pickLocalized(branding.slogan);
  const heroDesc = pickLocalized(branding.hero?.description);
  const footerTagline = pickLocalized(branding.footer?.tagline);

  const menuDescription =
    heroDesc ||
    [slogan, footerTagline].filter(Boolean).join(" — ") ||
    `المنيو الرقمي الرسمي لـ ${businessName} — تصفح أشهى الحلويات والمخبوزات والمشروبات الطازجة واطلب مباشرة عبر واتساب.`;

  const menuImage = toAbsoluteUrl(
    branding.coverImage?.trim() || "/products/seasonal-offers.jpg",
    safeOrigin,
  );
  const showProductImages = branding.showProductImages !== false;

  if (parsed.view === "product" && parsed.productParam) {
    const product = findProductByParam(parsed.productParam, products);
    if (product) {
      const productName = pickLocalized(product.name) || businessName;
      const productDesc = pickLocalized(product.description);
      const category = categories.find((c) => String(c._id) === String(product.categoryId));
      const categoryName = pickLocalized(category?.name);
      const priceText = formatOgPrice(product);
      const canonicalSlug = getProductSlug(product, products);
      const canonicalUrl = `${safeOrigin}${parsed.tenantPrefix}/product/${encodeURIComponent(canonicalSlug)}`;

      const title = priceText
        ? `${productName} — ${priceText} | ${businessName}`
        : `${productName} | ${businessName}`;
      const description =
        productDesc ||
        (categoryName
          ? `${categoryName} — اطلب ${productName} الآن من ${businessName} عبر المنيو الرقمي.`
          : `اطلب ${productName} الآن من ${businessName} عبر المنيو الرقمي.`);
      const image =
        showProductImages && product.image?.trim()
          ? toAbsoluteUrl(product.image, safeOrigin)
          : menuImage;

      return {
        type: "product",
        siteName: businessName,
        title,
        description,
        image,
        imageAlt: `${productName} — ${businessName}`,
        url: canonicalUrl,
      };
    }
  }

  if (parsed.view === "menu" && parsed.catParam) {
    const category = findCategoryByParam(parsed.catParam, categories);
    if (category) {
      const categoryName = pickLocalized(category.name);
      const categoryDesc = pickLocalized(category.description);
      const catSlug = getCategorySlug(category, categories);
      const canonicalUrl = `${safeOrigin}${parsed.tenantPrefix}/menu?cat=${encodeURIComponent(catSlug)}`;
      const firstCatProductImage = showProductImages
        ? products.find((p) => String(p.categoryId) === String(category._id) && p.image?.trim())?.image
        : "";
      const image = branding.coverImage?.trim()
        ? menuImage
        : firstCatProductImage
          ? toAbsoluteUrl(firstCatProductImage, safeOrigin)
          : menuImage;

      return {
        type: "website",
        siteName: businessName,
        title: `${categoryName} | ${businessName}`,
        description: categoryDesc || menuDescription,
        image,
        imageAlt: `${categoryName} — ${businessName}`,
        url: canonicalUrl,
      };
    }
  }

  const canonicalPath =
    parsed.view === "menu" ? `${parsed.tenantPrefix}/menu` : parsed.tenantPrefix || "/";
  const title =
    parsed.view === "menu"
      ? `المنيو | ${businessName}`
      : `${businessName} | المنيو الرقمية`;

  return {
    type: "website",
    siteName: businessName,
    title,
    description: menuDescription,
    image: menuImage,
    imageAlt: `${businessName} — المنيو الرقمية`,
    url: `${safeOrigin}${canonicalPath}`,
  };
}

export function renderOgHtml(meta) {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const siteName = escapeHtml(meta.siteName);
  const image = escapeHtml(meta.image);
  const imageAlt = escapeHtml(meta.imageAlt || meta.title);
  const url = escapeHtml(meta.url);
  const type = escapeHtml(meta.type || "website");
  const isHttpsImage = /^https:\/\//i.test(meta.image || "");

  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:locale" content="ar_EG" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    ${isHttpsImage ? `<meta property="og:image:secure_url" content="${image}" />` : ""}
    <meta property="og:image:alt" content="${imageAlt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:image:alt" content="${imageAlt}" />
  </head>
  <body>
    <main>
      <h1>${title}</h1>
      <p>${description}</p>
      <a href="${url}">${title}</a>
    </main>
  </body>
</html>`;
}
