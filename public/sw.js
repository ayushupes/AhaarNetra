const CACHE_NAME = 'aahar-netra-v3';
const PUBLIC_SHELL = ['/', '/index.html', '/favicon.svg', '/trinetra-tandav-logo.jpg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache authenticated or personal endpoints
  if (
    url.pathname.startsWith('/api/v1/auth') ||
    url.pathname.startsWith('/api/v1/admin') ||
    url.pathname.startsWith('/api/v1/history') ||
    url.pathname.startsWith('/api/v1/favorites') ||
    url.pathname.startsWith('/api/v1/intake') ||
    url.pathname.startsWith('/api/v1/chat')
  ) {
    return;
  }

  // Public product barcode & encyclopedia responses: network-first with offline cache fallback
  if (
    url.pathname.startsWith('/api/v1/products/barcode/') ||
    url.pathname.startsWith('/api/v1/ingredients/')
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Navigation requests: network-first, fallback to cached shell
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
  }
});
