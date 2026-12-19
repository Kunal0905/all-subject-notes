/* Study Notes service worker — NEWEST VERSION ALWAYS WINS.
   Network-first: when online, the latest files are fetched (bypassing the HTTP cache)
   and the offline copy is refreshed. The cache is used only when the network is
   unavailable or very slow. Bump VERSION to force-clear older caches. */
const VERSION = 'v5';
const CACHE = 'study-notes-' + VERSION;
const PRECACHE = [
  './', 'index.html', 'manifest.webmanifest',
  'fonts.css', 'announcement.json',
  'bricolage-grotesque-latin-600-normal.woff2',
  'bricolage-grotesque-latin-800-normal.woff2',
  'source-sans-3-latin-400-normal.woff2',
  'source-sans-3-latin-600-normal.woff2',
  'icon-192.png', 'icon-512.png',
  'maskable-192.png', 'maskable-512.png',
  'apple-touch-icon.png'
];
const NETWORK_TIMEOUT = 4000; // ms before falling back to the cached copy

self.addEventListener('install', e => {
  self.skipWaiting(); // new version activates immediately
  e.waitUntil(caches.open(CACHE).then(c =>
    Promise.all(PRECACHE.map(u =>
      fetch(new Request(u, { cache: 'reload' })).then(r => r.ok && c.put(u, r)).catch(() => {})
    ))
  ));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys())
      if ((k.startsWith('physics-notes-') || k.startsWith('study-notes-')) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const isNav = req.mode === 'navigate';
  const key = isNav ? 'index.html' : req;
  const fresh = fetch(new Request(req, { cache: 'no-cache' }))
    .then(res => {
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    });
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NETWORK_TIMEOUT));
  try {
    return await Promise.race([fresh, timeout]);
  } catch (err) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) { fresh.catch(() => {}); return hit; } // keep updating cache in background
    try { return await fresh; } catch (e2) {
      return isNav ? (await cache.match('index.html')) || Response.error() : Response.error();
    }
  }
}
