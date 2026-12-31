// 樂透研究室 Service Worker：網路優先（Network-First）＋ 離線快取回退
const CACHE_NAME = 'lotto-research-pwa-v9';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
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
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // manifest.json 一律強制 no-store 穿透快取，確保即時同步最新快照
  const fetchReq = url.pathname.endsWith('/manifest.json')
    ? new Request(req, { cache: 'no-store' })
    : req;

  event.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (res && res.ok && !url.pathname.endsWith('/manifest.json')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
