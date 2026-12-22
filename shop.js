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
const SKIN_SWATCH = { sk_oled: ['#000', '#0a0a0a'], sk_sunset: ['#2a1420', '#ff9a5a'], sk_forest: ['#0d1f17', '#4ade80'], sk_ice: ['#0c1a2b', '#7dd3fc'], cs_neon: ['#150a45', '#ff3df2'], cs_candy: ['#2a1633', '#ff8bd0'], cs_crimson: ['#1f0a10', '#ff4d6d'], cs_gold: ['#1d1505', '#ffcf3a'] };

let catalog = [], owned = new Set(), equipped = {}, tab = 'name_effect', back = null, previewing = null;

/* ---------- applying cosmetics ---------- */
const SLOT_TO_COL = { name_effect: 'name_effect', frame: 'frame', skin: 'skin' };
/* ---------- PokéCoin items (bought with casino coins; stored in this browser) ---------- */
const COIN_ITEMS = [
  ['name_effect', 'cn_pika', 'Pika spark', 'A yellow name that crackles and flickers like electricity.', 400],
  ['name_effect', 'cn_neon', 'Neon sign', 'A glowing pink arcade sign that buzzes on and off.', 600],
  ['name_effect', 'cn_frost', 'Frostbite', 'Icy outlined lettering with a cold blue glow.', 600],
  ['name_effect', 'cn_ball', 'Poké Ball', 'Red on top, white on the bottom — just like a Poké Ball.', 1500],
  ['frame', 'cf_aqua', 'Aqua dash', 'A teal dashed border with a soft glow.', 500],
  ['frame', 'cf_ball', 'Poké Ball frame', 'Red top edge, white bottom edge.', 700],
  ['frame', 'cf_flame', 'Flame frame', 'A flickering red-orange fire border.', 900],
  ['frame', 'cf_amethyst', 'Amethyst', 'Purple border wrapped in a silver ring.', 1800],
  ['skin', 'cs_neon', 'Neon night', 'Arcade purple with hot-pink accents.', 800],
  ['skin', 'cs_candy', 'Candy', 'Sweet pinks and plums.', 800],
  ['skin', 'cs_crimson', 'Crimson', 'Deep red on near-black.', 1000],
  ['skin', 'cs_gold', 'High roller', 'Black and gold luxury.', 2500],
  ['perk', 'perk_saver', 'Streak Saver', 'Keeps your daily-reward streak alive if you miss one day. Stackable — one is used automatically.', 250],
].map(([kind, id, name, description, price], i) => ({ kind, id, name, description, price, sort: i }));
const COIN_IDS = new Set(COIN_ITEMS.map(i => i.id));
const COIN_RENAME = { fx_pika: 'cn_pika', fx_neon: 'cn_neon', fx_frost: 'cn_frost', fr_flame: 'cf_flame', sk_neon: 'cs_neon', sk_candy: 'cs_candy', sk_gold: 'cs_gold' };   // ids used before the cn_/cf_/cs_ prefixes
function coinState() {
  try {
    const s = JSON.parse(store.get('pdx.coinshop.v1') || '{}') || {}, fix = id => COIN_RENAME[id] || id, ok = id => COIN_IDS.has(id);
    const equip = {}; Object.entries(s.equip || {}).forEach(([k, v]) => { if (ok(fix(v))) equip[k] = fix(v); });
    return { owned: [...new Set((s.owned || []).map(fix))].filter(ok), equip };
  } catch { return { owned: [], equip: {} }; }
}
let CS = coinState();
const saveCS = () => store.set('pdx.coinshop.v1', JSON.stringify(CS));
const coinSlot = k => k === 'name_effect' ? 'name_effect' : k;
const casino = () => window.PDX_CASINO || null;

function applyMine(eq, preview) {
  const b = document.body, ce = preview ? {} : CS.equip;
  [...b.classList].filter(c => c.startsWith('pframe-')).forEach(c => b.classList.remove(c));
  const frame = (ce.frame || (eq && eq.frame)), skin = (ce.skin || (eq && eq.skin));
  if (frame) b.classList.add('pframe-' + frame);
  if (skin) b.dataset.skin = skin; else delete b.dataset.skin;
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
const fxFor = uid => (previewing && previewing.kind === 'name_effect' && me() && uid === me().id) ? previewing.id : (me() && uid === me().id && CS.equip.name_effect) ? CS.equip.name_effect : (fxCache.get(uid) || null);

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

/* ---------- shop page (its own tab) ---------- */
/* Shown when the database can't be reached (shop backend not switched on): same items, preview only. */
const FALLBACK = [
  ['name_effect', 'fx_ember', 'Ember', 'A warm, glowing orange name.'],
  ['name_effect', 'fx_aurora', 'Aurora', 'Green-and-violet northern-lights glow.'],
  ['name_effect', 'fx_shimmer', 'Gold shimmer', 'A shiny gold sweep across your name.'],
  ['name_effect', 'fx_rainbow', 'Rainbow', 'An animated rainbow name.'],
  ['frame', 'fr_gold', 'Golden frame', 'A gold border around your Pokédex cards.'],
  ['frame', 'fr_holo', 'Holo frame', 'Shifting holographic card borders.'],
  ['frame', 'fr_sakura', 'Sakura frame', 'Soft cherry-blossom pink borders.'],
  ['skin', 'sk_oled', 'OLED black', 'True black for OLED screens.'],
  ['skin', 'sk_sunset', 'Sunset', 'Warm dusk colours across the whole site.'],
  ['skin', 'sk_forest', 'Forest', 'Deep greens, easy on the eyes.'],
  ['skin', 'sk_ice', 'Glacier', 'Cool icy blues.'],
].map(([kind, id, name, description], i) => ({ kind, id, name, description, price_cents: null, currency: 'usd', sort: i }));
let offline = false, wired = false;

function endPreview() { if (previewing) { previewing = null; applyMine(equipped); } }
function close() { endPreview(); }
function previewHtml(it) {
  if (it.kind === 'perk') return `<div class="shPrev"><div class="shPerk">🛡️</div></div>`;
  if (it.kind === 'name_effect') return `<div class="shPrev"><span class="shName ${esc(it.id)}">Trainer</span></div>`;
  if (it.kind === 'frame') return `<div class="shPrev"><div class="shCard pframe-${esc(it.id)}"></div></div>`;
  const [a, b] = SKIN_SWATCH[it.id] || ['#111', '#888'];
  return `<div class="shPrev"><div class="shSwatch" style="background:linear-gradient(135deg,${a},${b})"></div></div>`;
}
function render() {
  const host = $('#shBody'); if (!host) return;
  if (tab === 'coins') return renderCoins(host);
  const signed = !!(me() && sb());
  const items = catalog.filter(i => i.kind === tab);
  const eqNames = KINDS.map(([k, l]) => {
    const id = equipped[SLOT_TO_COL[k]]; const it = id && catalog.find(x => x.id === id);
    return it ? `<span class="shTag on" style="position:static">${esc(it.name)}</span>` : '';
  }).join('');
  host.innerHTML = `
    <div class="shTabs">${KINDS.map(([k, l]) => `<button type="button" class="xbtn ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}<button type="button" class="xbtn ${tab === 'coins' ? 'on' : ''}" data-tab="coins">🪙 ${T('PokéCoin items')}</button>
      ${previewing ? `<button type="button" class="xbtn" data-a="endprev" style="margin-inline-start:auto">${T('Stop previewing')}</button>` : ''}</div>
    ${offline ? `<div class="shNote shBanner">${T('Checkout isn’t switched on yet — you can still try everything on. Items will be buyable as soon as the shop opens.')}</div>`
      : !signed ? `<div class="shNote shBanner">${T('Sign in to buy or equip cosmetics.')}</div>` : (eqNames ? `<div class="shNote muted">${T('Equipped')}: ${eqNames}</div>` : '')}
    <div class="shGrid">${items.map(it => {
      const has = !offline && (owned.has(it.id) || it.price_cents === 0);
      const on = !offline && equipped[SLOT_TO_COL[it.kind]] === it.id;
      const trying = previewing && previewing.id === it.id;
      const actions = offline
        ? `<button class="xbtn" disabled>${T('Coming soon')}</button>`
        : !signed ? ''
        : has ? (on ? `<button class="xbtn on" data-a="unequip">${T('Unequip')}</button>` : `<button class="xbtn primary" data-a="equip">${T('Equip')}</button>`)
            + (owned.has(it.id) ? `<span class="shTag">${T('Owned')}</span>` : '')
        : `<button class="xbtn primary" data-a="buy">${T('Buy')} · ${money(it.price_cents, it.currency)}</button><button class="xbtn" data-a="gift" title="${esc(T('Gift to a friend'))}">🎁</button>`;
      return `<div class="shItem ${on ? 'on' : ''} ${trying ? 'trying' : ''}" data-id="${esc(it.id)}" data-kind="${esc(it.kind)}">
        ${previewHtml(it)}
        <b>${esc(it.name)}</b><small class="muted">${esc(it.description)}</small>
        <div class="shAct">${actions}<button class="xbtn" data-a="try" title="${esc(T('Try it on'))}">👁 ${T('Try')}</button></div>
        ${on ? `<span class="shTag on">${T('Equipped')}</span>` : ''}
      </div>`;
    }).join('') || '<div class="empty small">—</div>'}</div>
    <p class="muted shFoot">${T('Cosmetics only — nothing here changes how the tracker, trading or matching works.')}<br>${T('Payments are handled by Stripe. You’ll be taken to a secure checkout page.')}</p>`;
  if (window.PDX_I18N) window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
}


function renderCoins(host) {
  const bal = casino() ? casino().coins : 0, saver = casino() ? casino().savers : 0;
  const KL = { name_effect: 'Name effects', frame: 'Card frames', skin: 'Site skins', perk: 'Casino perks' };
  const tabsHtml = KINDS.map(([k, l]) => `<button type="button" class="xbtn" data-tab="${k}">${l}</button>`).join('') + `<button type="button" class="xbtn on" data-tab="coins">🪙 ${T('PokéCoin items')}</button>`
    + (previewing ? `<button type="button" class="xbtn" data-a="endprev" style="margin-inline-start:auto">${T('Stop previewing')}</button>` : '');
  const card = it => {
    const has = CS.owned.includes(it.id), slot = coinSlot(it.kind), on = CS.equip[slot] === it.id, trying = previewing && previewing.id === it.id;
    const act = it.kind === 'perk'
      ? `<button class="xbtn primary" data-a="coinbuy" ${bal < it.price ? 'disabled' : ''}><span class="shPrice"><i></i>${it.price.toLocaleString()}</span></button><span class="shTag">${T('Owned')}: ${saver}</span>`
      : has ? (on ? `<button class="xbtn on" data-a="coinunequip">${T('Unequip')}</button>` : `<button class="xbtn primary" data-a="coinequip">${T('Equip')}</button>`) + `<span class="shTag">${T('Owned')}</span>`
      : `<button class="xbtn primary" data-a="coinbuy" ${bal < it.price ? 'disabled' : ''}><span class="shPrice"><i></i>${it.price.toLocaleString()}</span></button>`;
    return `<div class="shItem ${on ? 'on' : ''} ${trying ? 'trying' : ''}" data-id="${esc(it.id)}" data-kind="${esc(it.kind)}">${previewHtml(it)}<b>${esc(it.name)}</b><small class="muted">${esc(it.description)}</small>
      <div class="shAct">${act}${it.kind === 'perk' ? '' : `<button class="xbtn" data-a="try">👁 ${T('Try')}</button>`}</div>${on ? `<span class="shTag on">${T('Equipped')}</span>` : ''}</div>`;
  };
  host.innerHTML = `<div class="shTabs">${tabsHtml}</div>
    <div class="shCoinBal"><i></i><span id="shCoinN">${bal.toLocaleString()}</span> PokéCoins</div>
    <div class="shNote muted">${T('Earn PokéCoins in the Casino tab, then spend them here. These items are saved in this browser and only you see them.')} <a href="/casino" data-casino>🎰 ${T('Go to the Casino')}</a></div>
    ${Object.entries(KL).map(([k, l]) => `<h4 style="margin:18px 0 8px">${T(l)}</h4><div class="shGrid">${COIN_ITEMS.filter(i => i.kind === k).map(card).join('')}</div>`).join('')}
    <p class="muted shFoot">${T('Cosmetics only — PokéCoins have no real-world value.')}</p>`;
}

async function mount() {
  const v = $('#shopView'); if (!v) return;
  if (!$('#shBody', v)) {
    v.innerHTML = `<div class="panel shPage"><div class="xhead"><div><b class="shTitle">🛍️ ${T('Shop')}</b>
      <div class="muted">${T('Name effects, card frames and site skins to make your tracker yours.')}</div></div></div><div id="shBody"><div class="empty small">${T('Loading…')}</div></div></div>`;
  }
  if (!wired) { wired = true; v.addEventListener('click', onClick); }
  try { await load(); offline = false; }
  catch { offline = true; catalog = FALLBACK; owned = new Set(); equipped = {}; }
  render();
}

function open() {
  const b = document.querySelector('#viewbar [data-view="shop"]');
  if (b) b.click(); else { document.body.dataset.view = 'shop'; mount(); }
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


function coinAction(btn) {
  const card = btn.closest('.shItem'), id = card.dataset.id, it = COIN_ITEMS.find(x => x.id === id); if (!it) return;
  const a = btn.dataset.a, slot = coinSlot(it.kind);
  if (a === 'coinbuy') {
    if (!casino()) return toast(T('The casino isn’t loaded yet — try again in a second.'));
    if (it.kind !== 'perk' && CS.owned.includes(id)) return;
    if (!casino().spend(it.price)) { toast(T('Not enough PokéCoins — win some in the Casino!')); return render(); }
    if (it.kind === 'perk') casino().giveSaver(); else { CS.owned.push(id); CS.equip[slot] = id; saveCS(); }
    previewing = null; applyMine(equipped); render(); toast('🪙 ' + it.name);
  } else if (a === 'coinequip') { CS.equip[slot] = id; saveCS(); previewing = null; applyMine(equipped); render(); }
  else if (a === 'coinunequip') { delete CS.equip[slot]; saveCS(); applyMine(equipped); render(); }
}

async function onClick(e) {
  const tb = e.target.closest('[data-tab]');
  if (tb) { tab = tb.dataset.tab; if (previewing) { previewing = null; applyMine(equipped); } return render(); }
  const cg = e.target.closest('[data-casino]'); if (cg) { e.preventDefault(); const cb = document.querySelector('#viewbar [data-view="casino"]'); if (cb) cb.click(); return; }
  const btn = e.target.closest('[data-a]'); if (!btn) return;
  if (/^coin/.test(btn.dataset.a)) return coinAction(btn);
  if (btn.dataset.a === 'endprev') { endPreview(); return render(); }
  const card = btn.closest('.shItem'), id = card.dataset.id, kind = card.dataset.kind, a = btn.dataset.a;
  try {
    if (a === 'equip' || a === 'unequip') {
      const { error } = await sb().rpc('equip_cosmetic', { p_kind: kind, p_item: a === 'equip' ? id : null });
      if (error) throw error;
      previewing = null; await load(); render();
    } else if (a === 'try') {
      previewing = { id, kind };
      const mock = Object.assign({}, equipped, { [SLOT_TO_COL[kind]]: id });
      applyMine(mock, true);
      toast('👁 ' + (catalog.find(i => i.id === id) || {}).name); render();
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
let t0; new MutationObserver(() => { clearTimeout(t0); t0 = setTimeout(() => { paintNames(); }, 250); })
  .observe(document.documentElement, { childList: true, subtree: true });
let lastV = null;
new MutationObserver(() => {
  const v = document.body.dataset.view; if (v === lastV) return; const was = lastV; lastV = v;
  if (v === 'shop') mount(); else if (was === 'shop') endPreview();
}).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
if (document.body.dataset.view === 'shop') setTimeout(mount, 300);
})();
