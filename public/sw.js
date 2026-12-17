// Selah Progressive Web App Service Worker
const CACHE_NAME = "selah-pwa-v3";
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
  <title>Offline — Selah</title>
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
      max-width: 360px;
      width: 100%;
      background: rgba(255,255,255,0.85);
      border: 1px solid rgba(0,0,0,0.08);
      border-radius: 24px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 8px 24px -12px rgba(0,0,0,0.08);
    }
    img { width: 52px; height: 52px; border-radius: 14px; margin-bottom: 14px; }
    h1 { font-size: 20px; font-weight: 600; margin: 0 0 8px; }
    p { font-size: 14px; line-height: 1.6; color: #6B7280; margin: 0 0 20px; }
    button {
      border: 0;
      border-radius: 9999px;
      padding: 10px 20px;
      font-size: 14px;
      font-weight: 500;
      color: #fff;
      background: linear-gradient(135deg, #3c3bb8, #5b2ea8);
      cursor: pointer;
    }
  </style>
</head>
<body>
  <main>
    <img src="/pwa-192x192.png" alt="Selah" />
    <h1>You're offline</h1>
    <p>Reconnect to search live Scripture and load fresh prayers. Previously opened pages stay available offline.</p>
    <button type="button" onclick="location.reload()">Try again</button>
  </main>
</body>
</html>`;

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
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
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
  // falling back to cached page or branded offline shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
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
