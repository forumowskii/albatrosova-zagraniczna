const CACHE_NAME = 'albatrosova-app-v5';
const API_CACHE_NAME = 'albatrosova-api-v5';
const MAP_TILE_CACHE = 'albatrosova-map-tiles-v5';

// Static App Shell assets to pre-cache
const SCOPE = self.registration.scope;
const STATIC_ASSETS = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'manifest.json',
  SCOPE + 'icon.svg',
  SCOPE + 'icon-192.png',
  SCOPE + 'icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Pre-cache warning:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (![CACHE_NAME, API_CACHE_NAME, MAP_TILE_CACHE].includes(key)) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Map Tiles caching (OpenStreetMap / CartoDB / Stamen)
  if (
    url.hostname.includes('tile.openstreetmap.org') ||
    url.hostname.includes('cartocdn.com') ||
    url.hostname.includes('tile.stamen.com') ||
    url.hostname.includes('basemaps.cartocdn.com')
  ) {
    event.respondWith(
      caches.open(MAP_TILE_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) {
          // Serve from tile cache and update in background if online
          fetch(event.request).then((netRes) => {
            if (netRes && netRes.status === 200) {
              cache.put(event.request, netRes);
            }
          }).catch(() => {});
          return cachedResponse;
        }

        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.status === 200) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (e) {
          return new Response('', { status: 503, statusText: 'Tile offline' });
        }
      })
    );
    return;
  }

  // 2. API Endpoints caching
  if (url.pathname.startsWith('/api/')) {
    // For live positions and real departures: network first, fallback to cache
    if (
      url.pathname.includes('positions') ||
      url.pathname.includes('vehicles') ||
      url.pathname.includes('departures') ||
      url.pathname.includes('real-departures')
    ) {
      event.respondWith(
        fetch(event.request)
          .then(async (networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const cache = await caches.open(API_CACHE_NAME);
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(async () => {
            const cache = await caches.open(API_CACHE_NAME);
            const cached = await cache.match(event.request);
            if (cached) return cached;
            return new Response(JSON.stringify({ offline: true, error: 'Brak połączenia z siecią' }), {
              headers: { 'Content-Type': 'application/json' }
            });
          })
      );
      return;
    }

    // For static/schedule API data (stops, trips, shapes, routes, biletomaty): Stale-While-Revalidate
    event.respondWith(
      caches.open(API_CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedResponse) {
          return cachedResponse;
        }

        const networkRes = await fetchPromise;
        if (networkRes) return networkRes;

        return new Response(JSON.stringify({ offline: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // 3. Static App Shell & Assets (Network First with Cache Fallback)
  if (event.request.mode === 'navigate' || url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const ct = response.headers.get('content-type') || '';
          const isAsset = /\.(js|css|png|jpg|svg|woff2?)$/.test(url.pathname);
          if (response && response.status === 200 && !(isAsset && ct.includes('text/html'))) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(event.request);
          if (cached) return cached;
          const indexCached = await cache.match('/index.html');
          if (indexCached) return indexCached;
          return cache.match('/');
        })
    );
    return;
  }
});
