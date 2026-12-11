/* i18n.js — site-wide translation engine.
   • English text is the key. Language packs are plain JSON files in /lang/<code>.json ({ "English": "Translation" }), loaded on demand
     and cached by the service worker, so they also work offline.
   • Every piece of static or dynamically-rendered UI text (text nodes, placeholder, title, aria-label, alt, value of buttons) is translated
     in place by a MutationObserver — no module has to be rewritten. Anything missing from a pack stays in English.
   • Never touches user content (chat log, names, notes) or code — see SKIP below.
   • Numbers / dates / relative times use Intl with the active locale: PDX_I18N.num(), .date(), .ago().
   • Right-to-left languages flip <html dir> automatically (add the code to RTL when you ship one).
   API: window.PDX_I18N = { t(en, ...args), lang, set(code), langs, num, date, ago, missing(), openPicker() }.
   Debug: add ?i18nDebug=1 to see untranslated strings in the console. */
(() => {
'use strict';
const LANGS = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
];
const RTL = new Set(['ar', 'he', 'fa', 'ur']);
const KEY = 'pdx.lang';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP_TAG = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT', 'SVG', 'OPTION_NEVER']);
const SKIP_SEL = '[data-no-i18n],[translate="no"],#chatLog,.cname,.profileName,.chatwho-name,.cmsg,.dm-body,.suggBody,.tnoteedit,.noteText';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

let code = 'en';
let dict = Object.create(null);
const cache = Object.create(null);           // code -> dict
const seen = new Set();                      // English strings we looked up and could not translate
const debug = /[?&]i18nDebug=1/.test(location.search);

const norm = s => String(s).replace(/\s+/g, ' ').trim();
/* split "📖 Pokédex" into ['📖 ', 'Pokédex'] so emoji-prefixed labels still match their key */
const PREFIX = /^([^\p{L}\p{N}{(]+)(.+)$/u;

function lookup(raw) {
  const s = norm(raw);
  if (!s || code === 'en') return null;
  if (dict[s] != null && dict[s] !== '') return dict[s];
  const m = PREFIX.exec(s);
  if (m) {
    const t = dict[m[2]];
    if (t) return m[1] + t;
  }
  if (/\p{L}{3}/u.test(s) && s.length < 120) seen.add(s);
  return null;
}

function t(en, ...args) {
  let out = code === 'en' ? en : (dict[en] || en);
  if (args.length) out = out.replace(/\{(\d+)\}/g, (_, i) => (args[+i] != null ? args[+i] : ''));
  return out;
}

/* ---------- DOM translation ---------- */
const textOrig = new WeakMap();      // Text node -> { en, shown }
const attrOrig = new WeakMap();      // Element -> { attr: { en, shown } }
let busy = false;

function skipped(el) {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    if (SKIP_TAG.has(n.tagName.toUpperCase())) return true;
    if (n.matches && n.matches(SKIP_SEL)) return true;
    if (n.isContentEditable) return true;
  }
  return false;
}

function doText(node) {
  const cur = node.data;
  let rec = textOrig.get(node);
  if (rec && cur !== rec.shown) rec = null;            // the app wrote new text into this node: treat as a new English original
  const en = rec ? rec.en : cur;
  const lead = /^\s*/.exec(en)[0], tail = /\s*$/.exec(en)[0];
  const tr = code === 'en' ? null : lookup(en);
  const shown = tr ? lead + tr + tail : en;
  if (shown !== cur) node.data = shown;
  if (tr || rec) textOrig.set(node, { en, shown });
}

function doAttrs(el) {
  let rec = attrOrig.get(el);
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    let r = rec && rec[a];
    if (r && cur !== r.shown) r = null;
    const en = r ? r.en : cur;
    const tr = code === 'en' ? null : lookup(en);
    const shown = tr || en;
    if (shown !== cur) el.setAttribute(a, shown);
    if (tr || r) { rec = rec || {}; rec[a] = { en, shown }; }
  }
  if (rec) attrOrig.set(el, rec);
  if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) {
    const tr = lookup(el.value); if (tr) el.value = tr;
  }
}

function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) { if (root.parentElement && !skipped(root.parentElement)) doText(root); return; }
  if (root.nodeType !== 1 || skipped(root)) return;
  doAttrs(root);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (n.nodeType === 1) return (SKIP_TAG.has(n.tagName.toUpperCase()) || (n.matches && n.matches(SKIP_SEL))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let n;
  while ((n = tw.nextNode())) {
    if (n.nodeType === 1) doAttrs(n);
    else if (/\S/.test(n.data)) doText(n);
  }
}

function run(fn) { busy = true; try { fn(); } finally { busy = false; } }
function translateAll() {
  run(() => {
    walk(document.body);
    const ttl = document.querySelector('title');
    if (ttl) walk(ttl.firstChild);
  });
}

let pending = new Set(), scheduled = false;
const mo = new MutationObserver(muts => {
  if (busy || code === 'en' && !textOrig.size) return;
  for (const m of muts) {
    if (m.type === 'childList') m.addedNodes.forEach(n => pending.add(n));
    else if (m.type === 'characterData') pending.add(m.target);
    else if (m.type === 'attributes') pending.add(m.target);
  }
  if (!scheduled) {
    scheduled = true;
    (window.requestAnimationFrame || setTimeout)(() => {
      scheduled = false;
      const batch = pending; pending = new Set();
      run(() => batch.forEach(n => { if (n.isConnected) walk(n); }));
      if (debug) console.info('[i18n] untranslated:', [...seen]);
    });
  }
});

/* ---------- language loading ---------- */
async function load(c) {
  if (c === 'en') return Object.create(null);
  if (cache[c]) return cache[c];
  try {
    const r = await fetch(`/lang/${c}.json`, { cache: 'default' });
    if (!r.ok) throw new Error(r.status);
    cache[c] = Object.assign(Object.create(null), await r.json());
  } catch (e) {
    console.warn('[i18n] could not load', c, e);
    cache[c] = null;
  }
  return cache[c];
}

function detect() {
  const q = /[?&]lang=([a-z]{2})/i.exec(location.search);
  if (q && LANGS.some(l => l.code === q[1].toLowerCase())) return q[1].toLowerCase();
  const saved = store.get(KEY);
  if (saved && (saved === 'auto' || LANGS.some(l => l.code === saved))) {
    if (saved !== 'auto') return saved;
  }
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  const short = String(nav).slice(0, 2).toLowerCase();
  return LANGS.some(l => l.code === short) ? short : 'en';
}

async function set(c, opts = {}) {
  const auto = c === 'auto';
  const target = auto ? (() => { store.set(KEY, 'auto'); const nav = String((navigator.languages && navigator.languages[0]) || 'en').slice(0, 2).toLowerCase(); return LANGS.some(l => l.code === nav) ? nav : 'en'; })() : c;
  if (!auto && !opts.silent) store.set(KEY, c);
  const d = await load(target);
  if (target !== 'en' && !d) return false;
  code = target; dict = d || Object.create(null);
  document.documentElement.lang = code;
  document.documentElement.dir = RTL.has(code) ? 'rtl' : 'ltr';
  seen.clear();
  translateAll();
  document.dispatchEvent(new CustomEvent('pdx:lang', { detail: code }));
  return true;
}

/* ---------- formatting helpers ---------- */
const loc = () => (code === 'pt' ? 'pt-BR' : code);
const num = (n, o) => { try { return new Intl.NumberFormat(loc(), o).format(n); } catch { return String(n); } };
const date = (d, o) => { try { return new Intl.DateTimeFormat(loc(), o || { dateStyle: 'medium' }).format(new Date(d)); } catch { return String(d); } };
function ago(d) {
  const s = (new Date(d).getTime() - Date.now()) / 1000, a = Math.abs(s);
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  try {
    const f = new Intl.RelativeTimeFormat(loc(), { numeric: 'auto' });
    for (const [u, n] of units) if (a >= n) return f.format(Math.round(s / n), u);
    return f.format(Math.round(s), 'second');
  } catch { return date(d); }
}

/* ---------- picker UI ---------- */
function openPicker() {
  const cur = store.get(KEY) === 'auto' ? 'auto' : code;
  const back = document.createElement('div');
  back.className = 'cmpModal';
  back.setAttribute('data-no-i18n-root', '');
  back.innerHTML = `<div class="cmpSheet panel i18nSheet" role="dialog" aria-modal="true">
    <div class="xhead"><div><b>🌐 Language</b><div class="muted">Anything not translated yet shows in English.</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="i18nList">
      <button type="button" class="i18nOpt ${cur === 'auto' ? 'on' : ''}" data-l="auto"><span>Automatic (browser)</span></button>
      ${LANGS.map(l => `<button type="button" class="i18nOpt ${cur === l.code ? 'on' : ''}" data-l="${l.code}" translate="no"><span>${l.native}</span><small>${l.name}</small></button>`).join('')}
    </div>
    <div class="i18nFoot"><button type="button" class="xbtn" id="i18nMiss">Download untranslated strings</button>
      <a class="xbtn" href="https://discord.com/invite/f5MgdTFKRt" target="_blank" rel="noopener noreferrer">Help translate</a></div></div>`;
  document.body.appendChild(back);
  run(() => walk(back));
  back.addEventListener('click', async e => {
    if (e.target === back || e.target.closest('[data-close]')) return back.remove();
    const b = e.target.closest('[data-l]');
    if (b) {
      const ok = await set(b.dataset.l);
      back.remove();
      if (ok) toast(t('Language: {0}', b.dataset.l === 'auto' ? t('Automatic (browser)') : (LANGS.find(l => l.code === b.dataset.l) || {}).native));
    }
    if (e.target.id === 'i18nMiss') {
      const blob = new Blob([JSON.stringify(Object.fromEntries([...seen].sort().map(s => [s, ''])), null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `untranslated-${code}.json`; a.click();
    }
  });
}
function toast(m) {
  if (window.PDX_TOAST) return window.PDX_TOAST(m);
  if (window.toast) return window.toast(m);
}

/* header button */
function ensureHeaderButton() {
  if (document.getElementById('langBtn')) return;
  const hdr = document.querySelector('header');
  if (!hdr) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'langBtn'; b.className = 'langbtn'; b.title = 'Language'; b.setAttribute('aria-label', 'Language');
  b.innerHTML = '<span aria-hidden="true">🌐</span><b translate="no"></b>';
  b.onclick = openPicker;
  hdr.insertBefore(b, document.getElementById('installBtn') || hdr.lastChild);
  paintBtn();
}
function paintBtn() { const b = document.querySelector('#langBtn b'); if (b) b.textContent = code.toUpperCase(); }
document.addEventListener('pdx:lang', () => { paintBtn(); try { const b = document.getElementById('langBtn'); if (b) walk(b); } catch {} });

window.PDX_I18N = {
  t, set, num, date, ago, openPicker,
  get lang() { return code; },
  get langs() { return LANGS.slice(); },
  missing() { return [...seen]; },
};

async function boot() {
  ensureHeaderButton();
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  await set(detect(), { silent: true });
  paintBtn();
}
if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
