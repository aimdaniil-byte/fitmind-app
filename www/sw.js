/* FitMind service worker: app shell offline, index.html — network-first, /api/* — никогда не кэшируем */
const CACHE = 'fitmind-shell-v5';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './vendor/chart.umd.min.js',
  './vendor/html5-qrcode.min.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon-v2.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fitmind-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.pathname.includes('/api/')) return;          // API — всегда сеть, без кэша
  if (url.origin !== self.location.origin) return;     // чужие домены не трогаем

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isPage) {
    // network-first: свежая версия, офлайн — из кэша
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(async (res) => {
          if (res.status >= 500) return (await caches.match('./index.html')) || res;
          if (res.ok) {
            try {
              const cache = await caches.open(CACHE);
              await cache.put('./index.html', res.clone());
            } catch (_) {}
          }
          return res;
        })
        .catch(async () => (await caches.match('./index.html')) || (await caches.match('./')) || Response.error())
    );
    return;
  }

  const asset = SHELL.find((path) => new URL(path, self.location.href).href === url.href);
  if (!asset) return;
  e.respondWith((async () => {
    try {
      const response = await fetch(req, { cache: 'no-cache' });
      if (response.ok) {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(asset, response.clone());
        } catch (_) {}
      }
      if (response.status < 500) return response;
      return (await caches.match(asset)) || response;
    } catch (_) {
      return (await caches.match(asset)) || Response.error();
    }
  })());
});
