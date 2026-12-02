// Service worker: precache app files, cache-first, offline (design §9).
// When you change any app file, bump CACHE_VERSION (and APP_VERSION in js/version.js).
const CACHE_VERSION = 'drivelog-v1.0.1';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './vendor/chart.umd.min.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/main.js',
  './js/version.js',
  './js/db.js',
  './js/ui.js',
  './js/util.js',
  './js/i18n/sk.js',
  './js/services/data.js',
  './js/services/device.js',
  './js/services/stats.js',
  './js/services/backup.js',
  './js/views/setup.js',
  './js/views/dashboard.js',
  './js/views/history.js',
  './js/views/fuel.js',
  './js/views/trip.js',
  './js/views/stats.js',
  './js/views/settings.js',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('drivelog-') && k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    if (req.mode === 'navigate') {
      // Only the app itself falls back to the cached shell; other pages (e.g. tests/) load normally.
      const scope = new URL(self.registration.scope).pathname;
      const path = new URL(req.url).pathname;
      if (path === scope || path === scope + 'index.html') {
        return (await cache.match('./index.html')) || fetch(req);
      }
      return fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit || fetch(req);
  })());
});
