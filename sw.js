const APP_CACHE = 'pilot-ppu-app-v1';
const TILE_CACHE = 'pilot-ppu-charts-v1';

// Core app files to cache for instant offline startup
const CORE_FILES = [
  './',
  './index.html',
  './css/style.css',
  './lib/leaflet.css',
  './lib/leaflet.js',
  './js/config.js',
  './js/map.js',
  './js/gps.js',
  './js/anchor.js',
  './js/ais.js',
  './js/ruler.js',
  './js/app.js'
];

// 1. Install & Cache Core App Files
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(CORE_FILES))
  );
  self.skipWaiting();
});

// 2. Clean Up Old Caches on Update
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== APP_CACHE && key !== TILE_CACHE) {
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

// 3. Cache-First Strategy for Map Tiles + Network-Fallback for App Files
self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  const isMapTile =
    url.includes('arcgisonline.com') || url.includes('openseamap.org');

  if (isMapTile) {
    // Serve cached chart tile immediately if saved; otherwise download & save it
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) =>
        cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;

          return fetch(event.request)
            .then((networkResponse) => {
              if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
                cache.put(event.request, networkResponse.clone());
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);
        })
      )
    );
    return;
  }

  // For app HTML/CSS/JS files: try network first, fallback to offline cache
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        const clone = networkResponse.clone();
        caches.open(APP_CACHE).then((cache) => cache.put(event.request, clone));
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
