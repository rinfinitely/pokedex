/* Service worker v2 — deep offline.
   Caches (bump VERSION to force a clean slate):
     SHELL  the app itself: every script/stylesheet index.html references (read from index.html at install, so the exact ?v= URLs are saved),
            plus icons, manifest and offline.html.
     DATA   pokemon_images.txt, background.json, sprites.json and /lang/*.json — stale-while-revalidate, so the Pokédex and the
            translations open instantly offline and still pick up updates.
     IMAGES sprites / backgrounds from the image host. Saved the first time they load; offline.js can also download them all up front.
   Strategies: pages = network first (4 s) → saved copy → offline.html; versioned JS/CSS (?v=) = cache first (URL changes per release);
   everything else same-origin = stale-while-revalidate. Supabase / Discord / Stripe and every other API request is never touched.
   Messages from the page: PRECACHE {urls}, STATS, CLEAR_IMAGES, SKIP_WAITING. */
const VERSION = '20261211reg5';
const SHELL = 'pokedex-shell-' + VERSION;
const DATA = 'pokedex-data-' + VERSION;
const CACHE = 'pokedex-images-20261207a';       // images survive shell updates on purpose (big, rarely change)
const IMG_MAX = 16000;                          // entries; oldest are trimmed first
const IMG_PATH = /^\/(rinfinitely\/pokedex\/main\/(sprites|backgrounds)|Normal|Shiny|Backgrounds|normal|shiny|backgrounds|icons?)\//i;
const DATA_PATH = /^\/(pokemon_images\.txt|background\.json|sprites\.json|lang\/[a-z-]+\.json)$/i;
const STATIC = ['/', '/index.html', '/offline.html', '/manifest.webmanifest', '/favicon.svg', '/favicon.png', '/icon-192.png', '/icon-512.png',
  '/apple-touch-icon.png', '/shadow-aura.png', '/lucky-aura.png', '/lg-fly.png', '/report-icon.png', '/pokemon_images.txt', '/background.json', '/sprites.json'];

const put = (cache, req, res) => { if (res && res.ok) cache.put(req, res.clone()).catch(() => {}); return res; };
const timeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    let urls = new Set(STATIC); const libs = new Set();
    try {                                                   // exact versioned asset URLs, straight from the page
      const html = await (await fetch('/index.html', { cache: 'no-cache' })).text();
      for (const m of html.matchAll(/(?:src|href)="(\/[^"#]+\.(?:js|css)(?:\?[^"]*)?)"/g)) urls.add(m[1]);
      for (const m of html.matchAll(/(?:src|href)="(https:\/\/(?:cdn\.jsdelivr\.net|fonts\.gstatic\.com)\/[^"#]+)"/g)) libs.add(m[1]);   // supabase-js, fonts
    } catch {}
    ['en', 'es', 'fr', 'de', 'pt', 'ja'].forEach(l => l !== 'en' && urls.add(`/lang/${l}.json`));
    await Promise.all([...urls].map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await Promise.all([...libs].map(u => fetch(u).then(r => c.put(u, r)).catch(() => {})));   // opaque is fine for <script>
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  const keep = new Set([SHELL, DATA, CACHE]);
  for (const k of await caches.keys()) if (/^pokedex-(shell|data|images)-/.test(k) && !keep.has(k)) await caches.delete(k);
  // anything the old shell cache had that the new one lacks is already re-fetched; data cache is filled lazily
  if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.disable(); } catch {} }
  await self.clients.claim();
})()));

async function swr(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  const net = fetch(req).then(r => put(c, req, r)).catch(() => null);
  if (hit) { net.catch(() => {}); return hit; }
  return (await net) || Response.error();
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    /* pages (and SPA routes like /dex, /u/name): network first, then the saved shell, then the offline page */
    if (req.mode === 'navigate') {
      /* Do not use navigation preload — cancelled preloads spam the console and race the handler. */
      e.respondWith((async () => {
        const c = await caches.open(SHELL);
        try {
          const res = await timeout(fetch(req), 4000);
          if (res && res.ok) {
            c.put('/index.html', res.clone()).catch(() => {});
            return res;
          }
        } catch {}
        return (await c.match('/index.html')) || (await c.match('/')) || (await c.match('/offline.html')) || Response.error();
      })());
      return;
    }
    if (DATA_PATH.test(url.pathname)) { e.respondWith(swr(req, DATA)); return; }
    /* versioned scripts/styles: the URL changes with every release, so a saved copy is always the right one */
    if (/\.(js|css)$/i.test(url.pathname) && url.search.includes('v=')) {
      e.respondWith((async () => {
        const c = await caches.open(SHELL);
        const hit = await c.match(req);
        if (hit) return hit;
        try { return put(c, req, await fetch(req)); } catch { return Response.error(); }
      })());
      return;
    }
    if (/\.(js|css|png|svg|json|webmanifest|txt|woff2?|html)$/i.test(url.pathname)) { e.respondWith(swr(req, SHELL)); return; }
    return;
  }

  /* pinned third-party libraries + fonts: cache first (their URLs carry the version), so sign-in code still loads offline */
  if (/^(cdn\.jsdelivr\.net|fonts\.gstatic\.com|fonts\.googleapis\.com)$/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(SHELL);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(() => {}); return r; } catch { return Response.error(); }
    })());
    return;
  }

  /* cross-origin: only sprites / backgrounds from the image host */
  if (!IMG_PATH.test(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url.href);
    if (hit) return hit;
    try {
      const res = await fetch(url.href, { mode: 'cors', credentials: 'omit' });
      if (res.ok) { cache.put(url.href, res.clone()).catch(() => {}); trim(cache); }
      return res;
    } catch { return fetch(req).catch(() => Response.error()); }
  })());
});

let trimming = false;
async function trim(cache) {
  if (trimming) return; trimming = true;
  try {
    const keys = await cache.keys();
    if (keys.length > IMG_MAX) for (const k of keys.slice(0, keys.length - IMG_MAX + 500)) await cache.delete(k);
  } finally { trimming = false; }
}

/* ---------- page → worker messages ---------- */
async function reply(e, msg) {
  const src = e.source || (await self.clients.matchAll({ includeUncontrolled: true }))[0];
  if (src) src.postMessage(msg);
}
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'SKIP_WAITING') return self.skipWaiting();
  if (d.type === 'STATS') {
    e.waitUntil((async () => {
      const out = { type: 'STATS', images: 0, shell: 0, data: 0, usage: 0, quota: 0, persisted: false };
      for (const [k, n] of [[CACHE, 'images'], [SHELL, 'shell'], [DATA, 'data']]) { try { out[n] = (await (await caches.open(k)).keys()).length; } catch {} }
      try { const s = await navigator.storage.estimate(); out.usage = s.usage || 0; out.quota = s.quota || 0; out.persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch {}
      reply(e, out);
    })());
  }
  if (d.type === 'CLEAR_IMAGES') {
    e.waitUntil(caches.delete(CACHE).then(() => reply(e, { type: 'CLEARED' })));
  }
  if (d.type === 'PRECACHE' && Array.isArray(d.urls)) {
    e.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      const have = new Set((await cache.keys()).map(r => r.url));
      const todo = d.urls.filter(u => !have.has(u));
      const total = d.urls.length; let done = total - todo.length, failed = 0, i = 0;
      const post = fin => reply(e, { type: 'PRECACHE_PROGRESS', done, total, failed, final: !!fin });
      post();
      async function worker() {
        while (i < todo.length) {
          const u = todo[i++];
          try { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await cache.put(u, r); else failed++; } catch { failed++; }
          done++;
          if (done % 25 === 0) post();
        }
      }
      await Promise.all(Array.from({ length: 8 }, worker));
      post(true);
      trim(cache);
    })());
  }
});

/* ---------- Web Push (sent by the push-notify edge function) ---------- */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'GO Dex', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'GO Dex', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || 'godex', data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return (c.navigate ? c.navigate(url).then(x => (x || c).focus()) : c.focus()).catch(() => c.focus());
    return self.clients.openWindow(url);
  }));
});
