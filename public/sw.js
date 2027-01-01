const CACHE_PREFIX = "newsbloom-shell-";
const CACHE_NAME = CACHE_PREFIX + "v2";
const OFFLINE_URL = "/offline";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled([
      cache.add(OFFLINE_URL),
      cache.add("/pwa-icon.svg")
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key =>
        key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
      ).map(key => caches.delete(key))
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

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(OFFLINE_URL)) || Response.error()
      )
    );
    return;
  }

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
        await cache.put(request,response.clone());
      }

      return response;
    })());
  }
});

self.addEventListener("push", event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {body:event.data?.text() || ""};
  }

  const title = data.title || "NEWSBLOOM BD";
  const options = {
    body:data.body || "নতুন সংবাদ প্রকাশিত হয়েছে।",
    icon:"/pwa-icon.svg",
    badge:"/pwa-icon.svg",
    tag:data.tag || "newsbloom-breaking-news",
    renotify:true,
    data:{url:data.url || "/"}
  };

  event.waitUntil(self.registration.showNotification(title,options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil((async () => {
    let target;

    try {
      target = new URL(event.notification.data?.url || "/",self.location.origin);
      if (target.origin !== self.location.origin) {
        target = new URL("/",self.location.origin);
      }
    } catch {
      target = new URL("/",self.location.origin);
    }

    const windows = await self.clients.matchAll({
      type:"window",
      includeUncontrolled:true
    });

    for (const client of windows) {
      if (client.url.startsWith(self.location.origin)) {
        await client.focus();
        return;
      }
    }

    await self.clients.openWindow(target.href);
  })());
});
