const CACHE_NAME = 'area51-catalogo-v14';
const POSTER_CACHE = 'area51-posters-v1';
const MAX_CACHED_POSTERS = 800;

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=14',
  './app.js?v=14',
  './config.js',
  './lib/catalog-utils.js',
  './lib/idb-cache.js',
  './manifest.webmanifest',
  './assets/poster-fallback.svg',
];

const POSTER_HOSTS = new Set([
  'image.tmdb.org',
  'images.igdb.com',
  'blogger.googleusercontent.com',
  'lh3.googleusercontent.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== POSTER_CACHE)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

async function trimPosterCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED_POSTERS) return;
  const toDelete = keys.length - MAX_CACHED_POSTERS;
  for (let i = 0; i < toDelete; i += 1) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Lazy cache-first for external movie/game cover images
  if (POSTER_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(POSTER_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try {
          const res = await fetch(event.request);
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(event.request, res.clone());
            trimPosterCache(cache).catch(() => {});
          }
          return res;
        } catch {
          return caches.match('./assets/poster-fallback.svg');
        }
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Network-first with offline cache fallback for HTML, CSS, JS, and local JSON
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(async () => {
        const matched = await caches.match(event.request);
        if (matched) return matched;
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 503 });
      }),
  );
});
