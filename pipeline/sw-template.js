/* Offline support: the app shell and the walking network are cached so routing keeps
   working without a connection. Data files are refreshed from the network when possible. */
// Filled in at build time by the Vite plugin in vite.config.ts.
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `ttc-${VERSION}`;
self.addEventListener('install', (e) => {
  // everything needed to plan a trip offline, from the very first visit
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', ...PRECACHE])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // the design preview under ./apercu/ is a separate site with its own worker: leave it alone
  if (url.pathname.startsWith(new URL('./apercu/', self.location).pathname)) return;
  const isData = url.pathname.includes('/data/');
  const isPage = e.request.mode === 'navigate';
  if (isData || isPage) {
    // network first, cache as fallback
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(isPage ? './index.html' : e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(isPage ? './index.html' : e.request).then((r) => r || Response.error())),
    );
    return;
  }
  // hashed assets: cache first
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        }),
    ),
  );
});
