const APP_CACHE = 'adikuv-mega-viewer-shell-v9';
const TILE_CACHE = 'gps-tracker-tiles-v1';
const MAX_TILE_ENTRIES = 400;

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
  './js/ui/animControls.js',
  './js/ui/ioControls.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js'
];

const TILE_HOSTS = [
  'tile.openstreetmap.org',
  'tile.opentopomap.org',
  'server.arcgisonline.com'
];

const BYPASS_HOSTS = [
  'api.mapy.com',
  'api.mapy.cz'
];

function isTileRequest(url) {
  return TILE_HOSTS.some(host => url.hostname.endsWith(host));
}

function shouldBypassCache(url) {
  return BYPASS_HOSTS.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

async function trimTileCache() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  if (keys.length <= MAX_TILE_ENTRIES) return;
  const excess = keys.length - MAX_TILE_ENTRIES;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(cache => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k !== APP_CACHE && k !== TILE_CACHE)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // let browser handle Mapy.com tile/logo requests directly without SW caching
  if (shouldBypassCache(url)) return;

  if (isTileRequest(url)) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async cache => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try {
          const response = await fetch(event.request);
          if (response.ok || response.type === 'opaque') {
            cache.put(event.request, response.clone()).then(trimTileCache);
          }
          return response;
        } catch {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      const fetchPromise = fetch(event.request).then(response => {
        if (response && (response.ok || response.type === 'opaque')) {
          caches.open(APP_CACHE).then(cache => cache.put(event.request, response.clone()));
        }
        return response;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
