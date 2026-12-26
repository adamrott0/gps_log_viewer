const APP_CACHE = 'adikuv-mega-viewer-shell-v11';

const CDN_ASSETS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js'
];

const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/layout.css',
  './css/components.css',
  './css/modal.css',
  './js/main.js',
  './js/config.js',
  './js/state.js',
  './js/utils/geo.js',
  './js/utils/colors.js',
  './js/utils/format.js',
  './js/data/loader.js',
  './js/data/storage.js',
  './js/data/settingsStore.js',
  './js/data/cleaner.js',
  './js/data/filter.js',
  './js/data/exporter.js',
  './js/map/mapManager.js',
  './js/map/routeRenderer.js',
  './js/map/fogOfWar.js',
  './js/map/animator.js',
  './js/ui/layoutControls.js',
  './js/ui/filterControls.js',
  './js/ui/displayControls.js',
  './js/ui/paramsControls.js',
  './js/ui/poiPanel.js',
  './js/ui/statsPanel.js',
  './js/ui/gpxModal.js',
  './js/ui/exploredChartModal.js',
  './js/ui/animControls.js',
  './js/ui/ioControls.js',
  ...CDN_ASSETS
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// deletes all outdated caches including legacy gps-tracker-tiles-v1 (frees opaque quota)
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k !== APP_CACHE)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // serve pinned CDN libraries from precache (never write opaque responses)
  if (!isSameOrigin) {
    if (CDN_ASSETS.includes(event.request.url)) {
      event.respondWith(
        caches.match(event.request).then(cached => cached || fetch(event.request))
      );
    }
    return;
  }

  // network-first for app shell so online PWA gets updates immediately, cache fallback offline
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.ok && response.type !== 'opaque') {
          const clone = response.clone();
          caches.open(APP_CACHE).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
