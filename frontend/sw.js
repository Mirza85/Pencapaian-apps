const CACHE_NAME = 'zymuno-apps-v31';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './workspace.css',
  './changelog.css',
  './changelog.js',
  './changelog.json',
  './workspace.js',
  './pages/ai-funnel.js',
  './pages/gemini.js',
  './gemini.css',
  './app-hybrid.js',
  './xlsx-parsers.js',
  './xlsx-fallback.js',
  './app-core.js',
  './app-charts.js',
  './app-page-helpers.js',
  './pages/marketplace.js',
  './pages/iklan.js',
  './pages/data-varian.js',
  './pages/akuisisi.js',
  './pages/crm.js',
  './pages/analyst.js',
  './pages/overview.js',
  './forecast.css',
  './forecast.js',
  './pages/estimasi.js',
  './pages/evaluasi.js',
  './pages/aktivitas.js',
  './pages/tinjauan-produk.js',
  './pages/shopee-api-views.js',
  './pages/shopee-performance.js',
  './shopee-performance.css',
  './pages/shopee-clock.js',
  './pages/shopee-api.js',
  './pages/database-sku.js',
  './pages/kontribusi.js',
  './pages/analytics-stats.js',
  './pages/elasticity-model.js',
  './pages/budget-simulator.js',
  './pages/mmm-model.js',
  './pages/intelligence.js',
  './app-shell.js',
  './vendor/xlsx.full.min.js',
  './manifest.json',
  './icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jangan cache request API lokal Worker (/api/*), Apps Script, atau Google Sheets
  if (
    (url.origin === self.location.origin && url.pathname.startsWith('/api/')) ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('accounts.google.com') ||
    url.hostname.includes('docs.google.com')
  ) {
    return;
  }

  // Network-first untuk aset aplikasi lokal agar update Cloudflare selalu cepat
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Stale-while-revalidate untuk font CDN
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
