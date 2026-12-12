const APP_CACHE = 'pilot-ppu-app-v3';
const TILE_CACHE = 'pilot-ppu-charts-v2';

// Core app files to cache for instant offline startup
const CORE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './lib/leaflet.css',
  './lib/leaflet.js',
  './js/config.js',
  './js/map.js',
  './js/gps.js',
  './js/anchor.js',
  './js/ais.js',
  './js/ruler.js',
  './js/route.js',
  './js/docking.js',
  './js/chart-overlay.js',
  './js/harbour-layers.js',
  './js/ebl-vrm.js',
  './js/app.js'
];

// 1. Install & Cache Core App Files (resilient per-file caching so 1 missing optional file never blocks install)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_FILES.map((file) => cache.add(file).catch(() => null))
      )
    )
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

// 3. Cache-First Strategy for Map Tiles + Network-First for App Files
self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // Never intercept live Firebase Realtime DB stream requests
  if (url.includes('firebasedatabase.app') || url.includes('firebaseio.com') || event.request.method !== 'GET') {
    return;
  }


  const isMapTile =
    url.includes('arcgisonline.com') ||
    url.includes('openseamap.org') ||
    url.includes('openstreetmap.org') ||
    url.includes('gebco.net');

  if (isMapTile) {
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
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(APP_CACHE).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
