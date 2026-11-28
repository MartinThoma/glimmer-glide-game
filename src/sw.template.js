/*
 * Glimmerglide service worker. tools/build.mjs turns this template into
 * dist/sw.js by filling in the build id and the list of files to precache.
 *
 * Update strategy (see docs/RESEARCH.md, "Updates behind a CDN"):
 *  - The page registers `sw.js?v=<build id>`. A new build id is a new script
 *    URL, so neither the browser cache nor a CDN can serve an old worker.
 *  - Install downloads every file as `file?v=<build id>` (unique URLs again)
 *    into a cache named after the build, then activates immediately.
 *  - The page decides when to reload (never in the middle of a level).
 */

const BUILD_ID = '__BUILD_ID__';
const PRECACHE = ['__PRECACHE__'];
const CACHE_PREFIX = 'glimmerglide-';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(
        PRECACHE.map(async (file) => {
          const url = new URL(file, self.registration.scope);
          const fresh = new URL(url);
          fresh.searchParams.set('v', BUILD_ID);
          const response = await fetch(fresh, { cache: 'no-store' });
          if (!response.ok) throw new Error(`Precache failed for ${file}: ${response.status}`);
          await cache.put(url, response);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // always ask the network

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      if (request.mode === 'navigate') {
        const page = await cache.match(new URL('index.html', self.registration.scope));
        if (page) return page;
        return fetch(request);
      }
      const cached = await cache.match(request, { ignoreSearch: true });
      return cached ?? fetch(request);
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'GET_BUILD_ID') {
    event.source?.postMessage({ type: 'BUILD_ID', id: BUILD_ID });
  }
});
