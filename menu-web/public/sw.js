const SHELL_CACHE = "waleed-shell-v1";
const API_CACHE = "waleed-api-v1";
const MEDIA_CACHE = "waleed-media-v1";
const VALID_CACHES = new Set([SHELL_CACHE, API_CACHE, MEDIA_CACHE]);
const MAX_MEDIA_ENTRIES = 180;

const CORE_SHELL_URLS = ["/", "/index.html", "/manifest.webmanifest", "/logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          CORE_SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !VALID_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  } catch {
    /* Ignore cache trim errors. */
  }
}

function isMenuApiRequest(url) {
  return /\/api\/public\/[^/]+\/(menu|offers)$/.test(url.pathname);
}

function isMediaOrFontRequest(request, url) {
  if (request.destination === "image" || request.destination === "font") return true;
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") return true;
  if (url.hostname === "media.waleed-eltantawy.com" || url.hostname.endsWith(".r2.dev")) return true;
  if (url.origin === self.location.origin && url.pathname.startsWith("/products/")) return true;
  return false;
}

function isStaticAssetRequest(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/assets/") ||
      url.pathname === "/manifest.webmanifest" ||
      url.pathname === "/logo.png")
  );
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && (response.headers.get("content-type") || "").includes("text/html")) {
      cache.put("/index.html", response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return (
      (await cache.match("/index.html")) ||
      (await cache.match("/")) ||
      new Response("Offline", { status: 503, statusText: "Offline" })
    );
  }
}

async function networkFirstApi(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: "OFFLINE" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      cache
        .put(request, response.clone())
        .then(() => (maxEntries ? trimCache(cacheName, maxEntries) : undefined))
        .catch(() => {});
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never cache the Service Worker script itself
  if (url.origin === self.location.origin && url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isMenuApiRequest(url)) {
    event.respondWith(networkFirstApi(request));
    return;
  }

  if (isStaticAssetRequest(url)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE, 0));
    return;
  }

  if (isMediaOrFontRequest(request, url)) {
    event.respondWith(cacheFirst(request, MEDIA_CACHE, MAX_MEDIA_ENTRIES));
  }
});
