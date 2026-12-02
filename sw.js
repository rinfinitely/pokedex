/* pokedex.world service worker — offline shell + sprite cache.
   Bump VERSION when you deploy changes. Never touches Supabase (auth/API/realtime) traffic. */
const VERSION = 'v1';
const SHELL_CACHE = 'pdx-shell-' + VERSION;
const DATA_CACHE = 'pdx-data-' + VERSION;
const IMG_CACHE = 'pdx-img-v1';
const IMG_MAX = 4000;
const SHELL = ['/', '/index.html', '/app.js', '/social.js', '/trading.js', '/admin.js', '/config.js',
  '/favicon.png', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'];
const DATA = ['/pokemon_catalog.json', '/background.json', '/unreleased_data.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const s = await caches.open(SHELL_CACHE), d = await caches.open(DATA_CACHE);
    await Promise.all([...SHELL.map(u => s.add(u).catch(() => {})), ...DATA.map(u => d.add(u).catch(() => {}))]);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [SHELL_CACHE, DATA_CACHE, IMG_CACHE];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, cacheName, fallbackUrl) {
  const c = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    return (await c.match(req)) || (fallbackUrl && (await c.match(fallbackUrl))) || Response.error();
  }
}
async function staleWhileRevalidate(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || Response.error();
}
async function trimImages(c) {
  const keys = await c.keys();
  if (keys.length > IMG_MAX) for (const k of keys.slice(0, keys.length - IMG_MAX)) await c.delete(k);
}
async function cacheFirstImage(req) {
  const c = await caches.open(IMG_CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); trimImages(c); }
    return res;
  } catch { return Response.error(); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in')) return;

  if (url.origin === location.origin) {
    if (req.mode === 'navigate') return e.respondWith(networkFirst(new Request('/index.html'), SHELL_CACHE, '/index.html'));
    if (url.pathname.endsWith('.json')) return e.respondWith(staleWhileRevalidate(req, DATA_CACHE));
    if (url.pathname.endsWith('.png')) return e.respondWith(staleWhileRevalidate(req, SHELL_CACHE));
    return e.respondWith(networkFirst(req, SHELL_CACHE));
  }
  if (url.hostname === 'raw.githubusercontent.com' && req.destination === 'image') return e.respondWith(cacheFirstImage(req));
});
