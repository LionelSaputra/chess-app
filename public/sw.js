const CACHE_NAME = 'caturcoach-v2';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/stockfish/stockfish-19-lite-single.js',
  '/stockfish/stockfish-19-lite-single.wasm',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(PRECACHE_URLS);
      const htmlRes = await cache.match('/index.html');
      if (htmlRes) {
        const html = await htmlRes.text();
        const assetUrls = Array.from(
          new Set(Array.from(html.matchAll(/["'](\/assets\/[^"']+)["']/g), (m) => m[1])),
        );
        if (assetUrls.length > 0) {
          await cache.addAll(assetUrls);
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept cross-origin API calls (Lichess Daily Puzzle, BYOK Gemini/OpenAI/Ollama)
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cached index.html offline fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Same-origin static assets & Stockfish WASM: cache-first with dynamic populate
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res.ok && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/stockfish/'))) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
    }),
  );
});
