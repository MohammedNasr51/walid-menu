import { parseOgRequest, renderOgHtml, resolveOgMeta } from "./_og-render.js";

const DEFAULT_API_URL = "https://walid-menu.mohamednasr.deno.net/api";

function getRequestOrigin(req) {
  const protoHeader = req.headers?.["x-forwarded-proto"];
  const hostHeader = req.headers?.["x-forwarded-host"] || req.headers?.host;
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || "https";
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || "walid-menu.vercel.app";
  return `${proto}://${host}`;
}

export default async function handler(req, res) {
  const origin = getRequestOrigin(req);
  const parsedUrl = new URL(req.url || "/", origin);
  const queryPath =
    (typeof req.query?.path === "string" && req.query.path) ||
    parsedUrl.searchParams.get("path") ||
    "";
  const rawPath =
    queryPath ||
    (parsedUrl.pathname && parsedUrl.pathname !== "/api/og" ? parsedUrl.pathname : "/");
  const searchParams = new URLSearchParams(parsedUrl.searchParams);
  if (req.query && typeof req.query === "object") {
    for (const [key, value] of Object.entries(req.query)) {
      if (key === "path" || searchParams.has(key)) continue;
      if (typeof value === "string") searchParams.set(key, value);
    }
  }
  const parsed = parseOgRequest(rawPath, searchParams);

  const apiBase = (process.env.VITE_API_URL || process.env.API_URL || DEFAULT_API_URL).replace(/\/+$/, "");
  let menuData = null;

  try {
    const response = await fetch(
      `${apiBase}/public/${encodeURIComponent(parsed.tenantSlug)}/menu`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8500),
      },
    );
    if (response.ok) {
      menuData = await response.json();
    }
  } catch {
    /* Fall back gracefully to default cafe OG tags if the API is temporarily unreachable. */
  }

  const meta = resolveOgMeta({ parsed, origin, data: menuData });
  const html = renderOgHtml(meta);

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    menuData
      ? "public, s-maxage=300, stale-while-revalidate=600"
      : "public, s-maxage=15, stale-while-revalidate=30",
  );
  res.setHeader("Vary", "User-Agent");
  res.end(html);
}
