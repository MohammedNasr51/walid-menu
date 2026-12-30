import { OG_BOT_UA_REGEX, parseOgRequest, renderOgHtml, resolveOgMeta } from "./api/_og-render.js";

const DEFAULT_API_ORIGIN = "https://api.waleed-eltantawy.com";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; worker-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.waleed-eltantawy.com https://media.waleed-eltantawy.com https://*.r2.dev https://fonts.googleapis.com https://fonts.gstatic.com https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Canonicalize www.waleed-eltantawy.com -> waleed-eltantawy.com
    if (url.hostname.toLowerCase() === "www.waleed-eltantawy.com") {
      url.hostname = "waleed-eltantawy.com";
      return Response.redirect(url.toString(), 301);
    }

    const ua = request.headers.get("user-agent") || "";
    if (request.method === "GET" && OG_BOT_UA_REGEX.test(ua)) {
      const parsed = parseOgRequest(url.pathname, url.searchParams);
      const apiOrigin = (env.API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/+$/, "");
      let menuData = null;

      try {
        const apiRes = await fetch(
          `${apiOrigin}/api/public/${encodeURIComponent(parsed.tenantSlug)}/menu`,
          {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(8500),
          },
        );
        if (apiRes.ok) {
          menuData = await apiRes.json();
        }
      } catch {
        // Fall back gracefully to default cafe OG tags if the API is temporarily unreachable.
      }

      const meta = resolveOgMeta({ parsed, origin: url.origin, data: menuData });
      const html = renderOgHtml(meta);

      return new Response(html, {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": menuData
            ? "public, s-maxage=300, stale-while-revalidate=600"
            : "public, s-maxage=15, stale-while-revalidate=30",
          Vary: "User-Agent",
        },
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }
    const contentType = headers.get("content-type") || "";
    if (contentType.includes("text/html") || url.pathname === "/sw.js") {
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
    }

    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
