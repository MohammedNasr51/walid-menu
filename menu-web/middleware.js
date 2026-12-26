import { OG_BOT_UA_REGEX } from "./api/_og-render.js";

export const config = {
  matcher: ["/"],
};

export default function middleware(request) {
  const ua = request.headers.get("user-agent") || "";
  if (!OG_BOT_UA_REGEX.test(ua)) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }
  const incoming = new URL(request.url);
  const target = new URL("/api/og", incoming.origin);
  target.searchParams.set("path", "/");
  for (const [key, value] of incoming.searchParams.entries()) {
    if (key !== "path") target.searchParams.set(key, value);
  }
  return new Response(null, {
    headers: { "x-middleware-rewrite": target.toString() },
  });
}
