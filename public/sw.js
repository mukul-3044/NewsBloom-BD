const CACHE_PREFIX = "newsbloom-shell-";
const CACHE_NAME = CACHE_PREFIX + "v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.allSettled([
      cache.add(OFFLINE_URL),
      cache.add("/pwa-icon.svg"),
    ]);

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname === "/sitemap.xml" ||
    url.pathname === "/news-sitemap.xml" ||
    url.pathname === "/robots.txt"
  ) return;

  // Network-first navigation; offline fallback only.
  // Article HTML is deliberately never cached.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(OFFLINE_URL)) || Response.error()
      )
    );
    return;
  }

  // Cache versioned Next.js static assets and the app icon.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/pwa-icon.svg"
  ) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;

      const response = await fetch(request);

      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }

      return response;
    })());
  }
});
