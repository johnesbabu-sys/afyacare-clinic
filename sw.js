const CACHE_NAME = 'afyacare-app-v3';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './manifest.json',
  './icon-512.svg',
  './icon-192.png',
  './icon-512.png'
];

function updateCache(request, response) {
  return caches.open(CACHE_NAME)
    .then((cache) => cache.put(request, response.clone()))
    .catch((error) => {
      console.error('Unable to update the AfyaCare offline cache.', error);
    });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith('afyacare-app-') && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);

  if (request.method !== 'GET' || requestUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-cache' }))
        .then((response) => {
          return response.ok ? updateCache(request, response).then(() => response) : response;
        })
        .catch(async (error) => {
          console.warn('Network unavailable; serving the cached app page.', error);
          const cachedPage = (await caches.match(request)) || (await caches.match('./index.html'));
          if (cachedPage) return cachedPage;
          throw error;
        })
    );
    return;
  }

  if (['script', 'style', 'image', 'font', 'manifest'].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;

        return fetch(request).then((response) => (
          response.ok ? updateCache(request, response).then(() => response) : response
        ));
      })
    );
  }
});
