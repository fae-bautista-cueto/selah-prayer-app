// Selah Progressive Web App Service Worker
const CACHE_NAME = "selah-pwa-v5";
const CHAPTER_CACHE_NAME = "selah-chapters-v1";
const MAX_CHAPTER_CACHE_ENTRIES = 20;

const SHELL_ASSETS = [
  "/manifest.json",
  "/icon.svg",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/pwa-maskable-512x512.png",
  "/apple-touch-icon.png",
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#FAF8F4" />
  <title>Offline — Selah Guided Way</title>
  <style>
    :root { color-scheme: light; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #FAF8F4;
      color: #1F2937;
      font-family: Inter, system-ui, -apple-system, sans-serif;
    }
    main {
      max-width: 380px;
      width: 100%;
      background: rgba(255,255,255,0.88);
      border: 1px solid rgba(0,0,0,0.08);
      border-radius: 24px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 8px 24px -12px rgba(0,0,0,0.08);
    }
    img { width: 52px; height: 52px; border-radius: 14px; margin-bottom: 14px; }
    h1 { font-size: 20px; font-weight: 600; margin: 0 0 8px; }
    p { font-size: 14px; line-height: 1.6; color: #6B7280; margin: 0 0 20px; }
    .actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    button, a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      border-radius: 9999px;
      padding: 0 20px;
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
    }
    button {
      border: 0;
      color: #fff;
      background: linear-gradient(135deg, #3c3bb8, #5b2ea8);
    }
    a {
      border: 1px solid rgba(0,0,0,0.12);
      color: #1F2937;
      background: #fff;
    }
  </style>
</head>
<body>
  <main>
    <img src="/pwa-192x192.png" alt="Selah Guided Way" />
    <h1>You're offline</h1>
    <p>Your saved bookmarks and recently opened Bible chapters stay available here without Wi-Fi or cell service.</p>
    <div class="actions">
      <a href="/bible">Open Bible</a>
      <button type="button" onclick="location.reload()">Try again</button>
    </div>
  </main>
</body>
</html>`;

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // Ignore cache trim errors gracefully
  }
}

function isBibleChapterPath(pathname) {
  return /^\/bible\/[^/]+\/\d+\/?$/i.test(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const validCaches = new Set([CACHE_NAME, CHAPTER_CACHE_NAME]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !validCaches.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => trimCache(CHAPTER_CACHE_NAME, MAX_CHAPTER_CACHE_ENTRIES))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (data.type === "CACHE_CHAPTER_ROUTE" && typeof data.url === "string" && isBibleChapterPath(data.url)) {
    event.waitUntil(
      caches
        .open(CHAPTER_CACHE_NAME)
        .then(async (cache) => {
          const existing = await cache.match(data.url);
          if (existing) return;
          const response = await fetch(data.url, { credentials: "same-origin" });
          if (response && response.ok && response.type === "basic") {
            await cache.put(data.url, response.clone());
            await trimCache(CHAPTER_CACHE_NAME, MAX_CHAPTER_CACHE_ENTRIES);
          }
        })
        .catch(() => undefined),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept API, Supabase auth/data, Vite HMR/module dev requests, or server functions.
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/_server") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/.vite/") ||
    url.pathname.startsWith("/__vite") ||
    url.pathname.startsWith("/node_modules/") ||
    url.pathname.startsWith("/src/")
  ) {
    return;
  }

  // Network-first for HTML navigation so fresh SSR content is always served when online,
  // caching recently opened Bible chapters in a bounded 20-entry cache and falling back smoothly offline.
  if (request.mode === "navigate") {
    const isChapterNav = isBibleChapterPath(url.pathname);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            const targetCache = isChapterNav ? CHAPTER_CACHE_NAME : CACHE_NAME;
            caches
              .open(targetCache)
              .then(async (cache) => {
                await cache.put(request, copy);
                if (isChapterNav) {
                  await trimCache(CHAPTER_CACHE_NAME, MAX_CHAPTER_CACHE_ENTRIES);
                }
              })
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cachedExact = await caches.match(request);
          if (cachedExact) return cachedExact;
          const cachedBible = await caches.match("/bible");
          if (cachedBible) return cachedBible;
          const cachedTruth = await caches.match("/truth");
          if (cachedTruth) return cachedTruth;
          const cachedHome = await caches.match("/");
          if (cachedHome) return cachedHome;
          return new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }),
    );
    return;
  }

  // Stale-while-revalidate for static assets (images, fonts, manifest, built CSS/JS).
  const isStaticAsset = /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|css|js|json)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});

// Calm Web Push readiness (requires VAPID / push server keys when backend push delivery is enabled)
self.addEventListener("push", (event) => {
  let payload = {
    title: "Selah Guided Way",
    body: "Someone, somewhere, just prayed for you.",
    url: "/profile?tab=prayers",
    tag: "selah-quiet-note",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: typeof parsed.title === "string" && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === "string" && parsed.body ? parsed.body : payload.body,
          url: typeof parsed.url === "string" && parsed.url.startsWith("/") ? parsed.url : payload.url,
          tag: typeof parsed.tag === "string" && parsed.tag ? parsed.tag : payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      tag: payload.tag,
      renotify: false,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/profile";
  // Only allow safe same-origin relative paths
  const safePath = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/profile";
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(targetUrl).then(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
