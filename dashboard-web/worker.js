const DEFAULT_API_ORIGIN = "https://walid-menu.mohamednasr.deno.net";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // First-party /api/* reverse proxy so auth cookies work reliably on Safari/iOS & Chrome
    if (url.pathname.startsWith("/api/")) {
      const apiOrigin = (env.API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/+$/, "");
      const targetUrl = new URL(url.pathname + url.search, apiOrigin);

      const proxyHeaders = new Headers(request.headers);
      proxyHeaders.delete("host");

      const init = {
        method: request.method,
        headers: proxyHeaders,
        redirect: "manual",
      };

      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }

      const upstream = await fetch(targetUrl.toString(), init);
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: upstream.headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
