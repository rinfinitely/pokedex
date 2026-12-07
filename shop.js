/* shop.js — cosmetics shop (UI + applying equipped items).
   Ownership, prices and equip rules are enforced in shop.sql; payment happens on Stripe via the shop-checkout /
   shop-webhook edge functions. This file never decides what you own — it only shows what the database says. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sb = () => window.PDX_SB || window.__pdxSb || null;
const T = (s, ...a) => (window.PDX_I18N ? window.PDX_I18N.t(s, ...a) : s.replace(/\{(\d+)\}/g, (_, i) => a[+i]));
const toast = m => (window.PDX_TOAST ? window.PDX_TOAST(m) : window.toast && window.toast(m));
const me = () => window.PDX_USER || null;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const money = (c, cur) => { try { return new Intl.NumberFormat(window.PDX_I18N ? (window.PDX_I18N.lang === 'pt' ? 'pt-BR' : window.PDX_I18N.lang) : undefined, { style: 'currency', currency: (cur || 'usd').toUpperCase() }).format(c / 100); } catch { return '$' + (c / 100).toFixed(2); } };

const KINDS = [
  ['name_effect', 'Name effects'],
  ['frame', 'Card frames'],
  ['skin', 'Site skins'],
];
/* swatches for skin previews */
const SKIN_SWATCH = { sk_oled: ['#000', '#0a0a0a'], sk_sunset: ['#2a1420', '#ff9a5a'], sk_forest: ['#0d1f17', '#4ade80'], sk_ice: ['#0c1a2b', '#7dd3fc'] };

let catalog = [], owned = new Set(), equipped = {}, tab = 'name_effect', back = null, previewing = null;

/* ---------- applying cosmetics ---------- */
const SLOT_TO_COL = { name_effect: 'name_effect', frame: 'frame', skin: 'skin' };
function applyMine(eq) {
  const b = document.body;
  [...b.classList].filter(c => c.startsWith('pframe-')).forEach(c => b.classList.remove(c));
  if (eq && eq.frame) b.classList.add('pframe-' + eq.frame);
  if (eq && eq.skin) b.dataset.skin = eq.skin; else delete b.dataset.skin;
  paintNames();
}
function cachedMine() { try { return JSON.parse(store.get('pdx.equipped') || 'null'); } catch { return null; } }

const fxCache = new Map();     // user id -> name effect id | null
let fxTimer = null; const fxWant = new Set();
function wantFx(ids) {
  ids.forEach(i => { if (i && !fxCache.has(i)) fxWant.add(i); });
  if (!fxWant.size || fxTimer || !sb()) return;
  fxTimer = setTimeout(async () => {
    fxTimer = null;
    const batch = [...fxWant].slice(0, 200); batch.forEach(i => fxWant.delete(i));
    try {
      const { data } = await sb().from('equipped_cosmetics').select('user_id,name_effect').in('user_id', batch);
      batch.forEach(i => fxCache.set(i, null));
      (data || []).forEach(r => fxCache.set(r.user_id, r.name_effect || null));
    } catch { batch.forEach(i => fxCache.set(i, null)); }
    paintNames();
    if (fxWant.size) wantFx([]);
  }, 150);
}
function setFx(el, id) {
  if (!el) return;
  [...el.classList].filter(c => c.startsWith('fx_')).forEach(c => el.classList.remove(c));
  if (id) el.classList.add(id);
}
function paintNames() {
  const uids = [];
  $$('#chatLog .cmsg[data-uid]').forEach(r => uids.push(r.dataset.uid));
  $$('.profileName[data-uid]').forEach(e => uids.push(e.dataset.uid));
  const mineId = me() && me().id;
  if (mineId) uids.push(mineId);
  wantFx([...new Set(uids)]);
  $$('#chatLog .cmsg[data-uid]').forEach(r => setFx($('.cname', r), fxFor(r.dataset.uid)));
  $$('.profileName[data-uid]').forEach(e => setFx(e, fxFor(e.dataset.uid)));
  if (mineId) $$('#chatWho .chatwho-name').forEach(e => setFx(e, fxFor(mineId)));
}
const fxFor = uid => (previewing && previewing.kind === 'name_effect' && me() && uid === me().id) ? previewing.id : (fxCache.get(uid) || null);

/* ---------- data ---------- */
async function load() {
  const c = sb(); if (!c) throw new Error('offline');
  const uid = me() && me().id;
  const [cat, own, eq] = await Promise.all([
    c.from('cosmetics').select('*').eq('active', true).order('sort'),
    uid ? c.from('user_cosmetics').select('item_id').eq('user_id', uid) : { data: [] },
    uid ? c.from('equipped_cosmetics').select('*').eq('user_id', uid).maybeSingle() : { data: null },
  ]);
  if (cat.error) throw cat.error;
  catalog = cat.data || [];
  owned = new Set((own.data || []).map(r => r.item_id));
  equipped = eq.data || {};
  if (uid) { fxCache.set(uid, equipped.name_effect || null); store.set('pdx.equipped', JSON.stringify(equipped)); applyMine(equipped); }
}

/* ---------- modal ---------- */
function close() {
  if (back) { back.remove(); back = null; }
  if (previewing) { previewing = null; applyMine(equipped); }
}
function previewHtml(it) {
  if (it.kind === 'name_effect') return `<div class="shPrev"><span class="shName ${esc(it.id)}">Trainer</span></div>`;
  if (it.kind === 'frame') return `<div class="shPrev"><div class="shCard pframe-${esc(it.id)}"></div></div>`;
  const [a, b] = SKIN_SWATCH[it.id] || ['#111', '#888'];
  return `<div class="shPrev"><div class="shSwatch" style="background:linear-gradient(135deg,${a},${b})"></div></div>`;
}
function render() {
  const signed = !!(me() && sb());
  const items = catalog.filter(i => i.kind === tab);
  $('#shBody', back).innerHTML = `
    <div class="shTabs">${KINDS.map(([k, l]) => `<button type="button" class="xbtn ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${signed ? '' : `<div class="muted shNote">${T('Sign in to buy or equip cosmetics.')}</div>`}
    <div class="shGrid">${items.map(it => {
      const has = owned.has(it.id) || it.price_cents === 0;
      const on = equipped[SLOT_TO_COL[it.kind]] === it.id;
      return `<div class="shItem ${on ? 'on' : ''}" data-id="${esc(it.id)}" data-kind="${esc(it.kind)}">
        ${previewHtml(it)}
        <b>${esc(it.name)}</b><small class="muted">${esc(it.description)}</small>
        <div class="shAct">${
          !signed ? ''
          : has ? (on ? `<button class="xbtn on" data-a="unequip">${T('Unequip')}</button>` : `<button class="xbtn primary" data-a="equip">${T('Equip')}</button>`)
              + (owned.has(it.id) ? `<span class="shTag">${T('Owned')}</span>` : '')
          : `<button class="xbtn primary" data-a="buy">${T('Buy')} · ${money(it.price_cents, it.currency)}</button><button class="xbtn" data-a="gift" title="${esc(T('Gift to a friend'))}">🎁</button>`
        }${it.kind !== 'name_effect' ? `<button class="xbtn" data-a="try">👁</button>` : ''}</div>
        ${on ? `<span class="shTag on">${T('Equipped')}</span>` : ''}
      </div>`;
    }).join('') || '<div class="empty small">—</div>'}</div>
    <p class="muted shFoot">${T('Cosmetics only — nothing here changes how the tracker, trading or matching works.')}<br>${T('Payments are handled by Stripe. You’ll be taken to a secure checkout page.')}</p>`;
  if (window.PDX_I18N) window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
}

async function open() {
  close();
  back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel shSheet" role="dialog" aria-modal="true"><div class="xhead"><div><b>🛍️ Cosmetics shop</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div><div id="shBody"><div class="empty small">Loading…</div></div></div>`;
  document.body.appendChild(back);
  back.addEventListener('click', onClick);
  try { await load(); render(); }
  catch (e) {
    $('#shBody', back).innerHTML = `<div class="empty small">${T('The shop isn’t switched on yet.')}</div>`;
  }
}

async function call(fn, body) {
  const { data, error } = await sb().functions.invoke(fn, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error === 'not_configured' ? T('The shop isn’t switched on yet.') : (j.error || msg); } catch {}
    throw new Error(msg);
  }
  return data;
}

async function onClick(e) {
  if (e.target === back || e.target.closest('[data-close]')) return close();
  const tb = e.target.closest('[data-tab]');
  if (tb) { tab = tb.dataset.tab; if (previewing) { previewing = null; applyMine(equipped); } return render(); }
  const btn = e.target.closest('[data-a]'); if (!btn) return;
  const card = btn.closest('.shItem'), id = card.dataset.id, kind = card.dataset.kind, a = btn.dataset.a;
  try {
    if (a === 'equip' || a === 'unequip') {
      const { error } = await sb().rpc('equip_cosmetic', { p_kind: kind, p_item: a === 'equip' ? id : null });
      if (error) throw error;
      previewing = null; await load(); render();
    } else if (a === 'try') {
      previewing = { id, kind };
      const mock = Object.assign({}, equipped, { [SLOT_TO_COL[kind]]: id });
      applyMine(mock);
      toast('👁 ' + (catalog.find(i => i.id === id) || {}).name);
    } else if (a === 'buy' || a === 'gift') {
      let gift = null;
      if (a === 'gift') {
        gift = (prompt(T("Friend's username")) || '').trim();
        if (!gift) return;
      }
      btn.disabled = true;
      const r = await call('shop-checkout', { item_id: id, gift_to: gift });
      if (r && r.url) location.href = r.url;
    }
  } catch (err) { toast(err.message || String(err)); btn.disabled = false; }
}

/* ---------- return from Stripe ---------- */
async function afterCheckout() {
  const m = /[?&]shop=(success|cancel)/.exec(location.search); if (!m) return;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch {}
  if (m[1] === 'cancel') return toast(T('Purchase cancelled.'));
  toast(T('Purchase complete — your item will appear in a moment.'));
  for (let i = 0; i < 6; i++) {          // the webhook can land a few seconds after the redirect
    await new Promise(r => setTimeout(r, 2500));
    if (!sb() || !me()) continue;
    const before = owned.size;
    try { await load(); } catch { continue; }
    if (owned.size > before || i === 5) break;
  }
  open();
}

/* ---------- boot ---------- */
function ensureNav() {
  if ($('#shopNavBtn')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'shopNavBtn'; b.className = 'viewbtn'; b.title = 'Cosmetics shop'; b.textContent = '🛍️';
  b.onclick = open;
  tools.insertBefore(b, tools.firstChild);
}
window.PDX_SHOP = { open, paintNames };

/* instant look from the last saved loadout, then confirm with the database once signed in */
const c0 = cachedMine(); if (c0) applyMine(c0);
let waitN = 0;
const wait = setInterval(async () => {
  waitN++;
  if (me() && sb()) {
    clearInterval(wait);
    try { await load(); } catch {}
    afterCheckout();
  } else if (waitN > 40) { clearInterval(wait); if (!me()) { store.del('pdx.equipped'); applyMine(null); } }
}, 500);
let t0; new MutationObserver(() => { clearTimeout(t0); t0 = setTimeout(() => { ensureNav(); paintNames(); }, 250); })
  .observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', ensureNav);
setTimeout(ensureNav, 1200);
})();
