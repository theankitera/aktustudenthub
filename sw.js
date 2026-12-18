/* AKTU Student Hub service worker.
   Strategy: network-first for same-origin GETs, so students always get the
   latest page when online; the cache is only an offline fallback.
   Cross-origin requests (fonts, lazy tool libraries, official AKTU links)
   are never intercepted. Bump CACHE_VERSION when the shell changes. */
const CACHE_VERSION = 'aktu-hub-v185';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/aktu-university-800.jpg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      // Ek shell file fail ho to baaki phir bhi cache hon — addAll ek
      // failure par poora offline shell rok deta tha.
      .then((cache) => Promise.allSettled(SHELL.map((path) => cache.add(path))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => {
          if (hit) return hit;
          // Sirf page navigation par index.html fallback do; photo/file
          // ki jagah HTML dene se tooti hui file jaisa vyavhaar hota hai.
          if (req.mode === 'navigate') return caches.match('/index.html');
          // Hero photo ka jo variant browser ne chuna wo cache mein na ho
          // to shell wala 800px variant de do — tooti photo se behtar hai.
          if (url.pathname.indexOf('/aktu-university') === 0) {
            return caches.match('/aktu-university-800.jpg').then((hero) =>
              hero || new Response('', { status: 504, statusText: 'Offline' }));
          }
          return new Response('', { status: 504, statusText: 'Offline' });
        })
      )
  );
});
