/* offline.js — offline manager: connectivity banner, "download for offline", storage meter, free-up-space.
   The caching itself is in sw.js; this file talks to it with postMessage. Edits made offline are already queued by
   extras.js (the 'pdx.sync.dirty' flag is set on every change and pushed when the connection returns) — this file only surfaces that. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const T = (s, ...a) => (window.PDX_I18N ? window.PDX_I18N.t(s, ...a) : s.replace(/\{(\d+)\}/g, (_, i) => a[+i]));
const toast = m => (window.PDX_TOAST ? window.PDX_TOAST(m) : window.toast && window.toast(m));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const swOK = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);
const pending = () => store.get('pdx.sync.dirty') === '1';
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const fmtBytes = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? Math.round(n / 1048576) + ' MB' : Math.round(n / 1024) + ' KB';

/* ---------- worker messaging ---------- */
async function worker() {
  if (!swOK) return null;
  const reg = await navigator.serviceWorker.ready;
  return navigator.serviceWorker.controller || reg.active;
}
const waiters = new Set();
if (swOK) navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; waiters.forEach(w => w(d)); });
function ask(type, extra, until) {
  return new Promise(async (resolve, reject) => {
    const w = await worker(); if (!w) return reject(new Error('no worker'));
    const fn = d => { if (d.type === until) { waiters.delete(fn); resolve(d); } };
    waiters.add(fn);
    w.postMessage(Object.assign({ type }, extra || {}));
    setTimeout(() => { waiters.delete(fn); reject(new Error('timeout')); }, 15000);
  });
}

/* ---------- connectivity banner ---------- */
let bar = null, hideT = null;
function showBar(kind) {
  clearTimeout(hideT);
  if (!bar) { bar = document.createElement('div'); bar.id = 'offBar'; bar.setAttribute('role', 'status'); bar.addEventListener('click', openManager); document.body.appendChild(bar); }
  bar.className = 'offBar ' + kind;
  bar.textContent = kind === 'off' ? '📴 ' + T('You’re offline — showing saved data. Changes sync when you’re back online.') : '✅ ' + T('Back online — syncing…');
  if (window.PDX_I18N) window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
  if (kind === 'on') hideT = setTimeout(() => { if (bar) { bar.remove(); bar = null; } }, 3500);
}
function net() {
  const off = !navigator.onLine;
  document.body.classList.toggle('is-offline', off);
  if (off) showBar('off'); else if (bar && bar.classList.contains('off')) showBar('on');
  paintBtn();
}
window.addEventListener('offline', net);
window.addEventListener('online', net);

/* ---------- manager modal ---------- */
let back = null, running = false;
async function refreshStats() {
  const box = $('#offStats', back); if (!box) return;
  let s = null;
  try { s = await ask('STATS', null, 'STATS'); } catch {}
  const est = !s && navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
  const usage = s ? s.usage : est ? est.usage : 0, quota = s ? s.quota : est ? est.quota : 0;
  const pct = quota ? Math.max(1, Math.round(usage / quota * 100)) : 0;
  const persisted = s ? s.persisted : false;
  box.innerHTML = `
    <div class="offRow"><span>${T('Saved on this device')}</span><b>${s ? s.images.toLocaleString() + ' 🖼 · ' + s.shell + ' 📄' : '—'}</b></div>
    <div class="offMeter" title="${pct}%"><i style="width:${Math.min(100, pct)}%"></i></div>
    <div class="offRow small muted"><span>${fmtBytes(usage)} / ${fmtBytes(quota)}</span><span>${persisted ? '🔒 ' : ''}${persisted ? T('Keep storage (don’t auto-clear)') : ''}</span></div>
    <div class="offRow"><span>${T('Changes waiting to sync')}</span><b>${pending() ? '⏳ 1+' : '✓ 0'}</b></div>
    ${!swOK ? '<div class="muted small">Offline mode needs the site to be served over https.</div>' : ''}
    ${!standalone() ? `<div class="muted small">💡 ${T('Install the app for the best offline experience.')}</div>` : ''}`;
  if (window.PDX_I18N) window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
}

async function download(all) {
  const p = window.PDX; if (!p || !p.offlineUrls) return toast('Pokédex is still loading');
  const urls = p.offlineUrls({ all });
  if (!urls.length) return toast('Pokédex is still loading');
  const c = navigator.connection;
  if (c && (c.type === 'cellular' || c.saveData) && !confirm(`≈ ${urls.length.toLocaleString()} images (${fmtBytes(urls.length * 9000)}). Continue on mobile data?`)) return;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  running = true;
  const bar = $('#offProg', back), txt = $('#offProgTxt', back);
  bar.parentElement.hidden = false;
  const fn = d => {
    if (d.type !== 'PRECACHE_PROGRESS') return;
    const pc = Math.round(d.done / Math.max(1, d.total) * 100);
    bar.style.width = pc + '%';
    txt.textContent = d.final ? T('Offline copy is ready.') + (d.failed ? ` (${d.failed} ✕)` : '') : T('Downloading… {0}%', pc);
    if (d.final) { running = false; waiters.delete(fn); store.set('pdx.offline.at', String(Date.now())); store.set('pdx.offline.mode', all ? 'all' : 'base'); refreshStats(); }
  };
  waiters.add(fn);
  const w = await worker(); if (!w) { running = false; return toast('No service worker'); }
  w.postMessage({ type: 'PRECACHE', urls });
}

function openManager() {
  if (back) back.remove();
  back = document.createElement('div');
  back.className = 'cmpModal';
  const at = +store.get('pdx.offline.at') || 0;
  back.innerHTML = `<div class="cmpSheet panel offSheet" role="dialog" aria-modal="true">
    <div class="xhead"><div><b>📴 Offline &amp; storage</b><div class="muted">${navigator.onLine ? T('Online') : T('Offline')}${at ? ' · ' + (window.PDX_I18N ? window.PDX_I18N.ago(at) : new Date(at).toLocaleDateString()) : ''}</div></div>
      <button type="button" class="xbtn" data-close>Close</button></div>
    <div id="offStats" class="offStats"><div class="empty small">Loading…</div></div>
    <h4>${T('Download for offline use')}</h4>
    <p class="muted small">${T('Sprites for every species and all backgrounds are saved on this device.')}</p>
    <div class="offProg" hidden><div class="offMeter"><i id="offProg"></i></div><small id="offProgTxt" class="muted"></small></div>
    <div class="xactions">
      <button type="button" class="xbtn primary" data-dl="base">⬇ ${T('Download for offline use')}</button>
      <button type="button" class="xbtn" data-dl="all" title="Forms, costumes, megas…">⬇ + forms &amp; costumes</button>
      <button type="button" class="xbtn" data-keep>🔒 ${T('Keep storage (don’t auto-clear)')}</button>
      <button type="button" class="xbtn" data-free>🧹 ${T('Free up space')}</button>
    </div></div>`;
  document.body.appendChild(back);
  if (window.PDX_I18N) window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
  back.addEventListener('click', async e => {
    if (e.target === back || e.target.closest('[data-close]')) { back.remove(); back = null; return; }
    const d = e.target.closest('[data-dl]'); if (d && !running) return download(d.dataset.dl === 'all');
    if (e.target.closest('[data-keep]')) {
      const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist().catch(() => false) : false;
      toast(ok ? '🔒 OK' : 'The browser declined — installing the app usually helps.'); return refreshStats();
    }
    if (e.target.closest('[data-free]')) {
      if (!confirm(T('Free up space') + '?')) return;
      try { await ask('CLEAR_IMAGES', null, 'CLEARED'); store.set('pdx.offline.at', ''); } catch {}
      refreshStats();
    }
  });
  refreshStats();
}

/* ---------- nav button ---------- */
function paintBtn() {
  const b = $('#offNavBtn'); if (!b) return;
  b.classList.toggle('offOn', !navigator.onLine);
  b.textContent = navigator.onLine ? '📴' : '📴!';
}
function ensureNav() {
  if ($('#offNavBtn')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'offNavBtn'; b.className = 'viewbtn'; b.title = 'Offline & storage'; b.onclick = openManager;
  tools.insertBefore(b, tools.firstChild); paintBtn();
}
window.PDX_OFFLINE = { open: openManager };
let t0; new MutationObserver(() => { clearTimeout(t0); t0 = setTimeout(ensureNav, 300); }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => { ensureNav(); net(); });
setTimeout(() => { ensureNav(); net(); }, 1000);
})();
