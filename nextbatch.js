/* nextbatch.js — friend compare, interactive trade cost, dex quick filters
   Loads after extras.js / features.js / app.js */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.PDX || null;
const sb = () => (window.PDX_SB && window.PDX_SB()) || (window.supabase && window.sb) || null;
const toast = (m, t) => (window.PDX_TOAST ? window.PDX_TOAST(m, t) : (window.toast && window.toast(m)));

/* Resolve supabase client the same way extras does */
function client() {
  try {
    if (typeof window.sb === 'function') return window.sb();
  } catch {}
  try {
    if (window.PDX && window.PDX.sb) return window.PDX.sb;
  } catch {}
  // extras.js defines sb() in closure — use global createClient from chat if exposed
  if (window.__pdxSb) return window.__pdxSb;
  return null;
}

// Hook into extras' sb via a tiny bridge once available
const waitSb = () => new Promise(resolve => {
  let n = 0;
  const t = setInterval(() => {
    n++;
    // chat.js / extras may attach later
    const c = window.__pdxSb || (window.supabaseClient) || null;
    if (c) { clearInterval(t); resolve(c); }
    if (n > 50) { clearInterval(t); resolve(null); }
  }, 100);
});

/* ========== 1) INTERACTIVE TRADE COST CALCULATOR ========== */
const BASE = { regular: 100, special: 20000, fresh: 20000, legendary: 1000000 };
const FRIEND_MULT = { good: 1, great: 0.8, ultra: 0.08, best: 0.04 };
function fmtDust(n) {
  n = Math.round(n);
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 ? 1 : 0) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(n % 1000 ? 1 : 0) + 'k';
  return String(n);
}
function estimateCost({ friendship, special, isNew, legendary }) {
  const m = FRIEND_MULT[friendship] || 1;
  let base = BASE.regular;
  if (legendary && isNew) base = BASE.legendary;
  else if (legendary) base = BASE.special; // special-tier for owned legendary
  else if (special && isNew) base = BASE.legendary;
  else if (special || isNew) base = BASE.special;
  return Math.round(base * m);
}

function enhanceCalc() {
  const box = $('#fCalc');
  if (!box || box.dataset.interactive === '1') return;
  box.dataset.interactive = '1';
  const panel = document.createElement('div');
  panel.className = 'fcInteractive panel';
  panel.innerHTML = `
    <div class="xhead"><div><b>🧮 Trade cost calculator</b>
      <div class="muted">Estimate stardust each trainer pays. In-game is always the source of truth.</div></div></div>
    <div class="fcCalcForm">
      <label>Friendship
        <select id="fcFriend">
          <option value="good">Good Friends</option>
          <option value="great">Great Friends</option>
          <option value="ultra">Ultra Friends</option>
          <option value="best" selected>Best Friends</option>
        </select>
      </label>
      <label class="xcheck"><input type="checkbox" id="fcSpecial"> Special trade (shiny / shadow / purified / costume / etc.)</label>
      <label class="xcheck"><input type="checkbox" id="fcNew"> New to either Pokédex</label>
      <label class="xcheck"><input type="checkbox" id="fcLegend"> Legendary / Mythical</label>
      <div class="fcResult" id="fcResult"><span class="fcDust">—</span><small>each trainer</small></div>
    </div>`;
  // insert after existing tables inside fCalc
  const layout = box.querySelector('.fcLayout') || box;
  layout.appendChild(panel);

  const paint = () => {
    const friendship = ($('#fcFriend') || {}).value || 'best';
    const special = !!($('#fcSpecial') || {}).checked;
    const isNew = !!($('#fcNew') || {}).checked;
    const legendary = !!($('#fcLegend') || {}).checked;
    const cost = estimateCost({ friendship, special, isNew, legendary });
    const el = $('#fcResult');
    if (el) el.innerHTML = `<span class="fcDust">${fmtDust(cost)}</span><small>stardust each trainer</small>`;
  };
  panel.addEventListener('change', paint);
  paint();
}

/* ========== 2) DEX QUICK FILTERS (24–27, 34–36, 140) ========== */
const QF_KEY = 'pdx.quickFilter';
const QUICK = [
  { id: '', label: 'All' },
  { id: 'missing_shiny', label: 'Have · missing shiny' },
  { id: 'missing_shadow', label: 'Shiny · missing shadow' },
  { id: 'shadow_not_purified', label: 'Shadow · not purified' },
  { id: 'not_lucky', label: 'Owned · not lucky' },
  { id: 'needed_shadow', label: 'Needed shadows' },
  { id: 'forms', label: 'Forms only' },
  { id: 'costumes', label: 'Costumes only' },
  { id: 'backgrounds', label: 'Backgrounds' },
];

function currentQF() {
  try { return localStorage.getItem(QF_KEY) || ''; } catch { return ''; }
}
function setQF(id) {
  try { localStorage.setItem(QF_KEY, id || ''); } catch {}
  paintQuickFilters();
  // Trigger re-render if PDX exposes it
  try {
    if (P() && typeof P().render === 'function') P().render();
    else if (typeof window.render === 'function') window.render();
    document.dispatchEvent(new CustomEvent('pdx:filter'));
  } catch {}
}

function paintQuickFilters() {
  let bar = $('#quickFilters');
  const host = $('#filters') || $('.filters') || $('#viewbar') || $('main');
  // Prefer the static shell in index.html so the chips never jump in later.
  if (!bar) {
    if (!host) return;
    bar = document.createElement('div');
    bar.id = 'quickFilters';
    bar.className = 'quickFilters';
    const vb = $('#viewbar');
    if (vb && vb.parentNode) vb.parentNode.insertBefore(bar, vb.nextSibling);
    else host.prepend(bar);
  }
  const cur = currentQF();
  bar.innerHTML = QUICK.map(q =>
    `<button type="button" class="qfChip${cur === q.id ? ' on' : ''}" data-qf="${esc(q.id)}">${esc(q.label)}</button>`
  ).join('');
  bar.onclick = e => {
    const b = e.target.closest('[data-qf]');
    if (!b) return;
    setQF(b.getAttribute('data-qf') || '');
  };
}

/* Hook filter into card visibility via MutationObserver on #grid — soft approach:
   after each render, hide cards that don't match. */
function entryData(id) {
  const p = P(); if (!p) return null;
  return p.data[id] || p.data[String(id)] || null;
}
function cardMatchesFilter(card, mode) {
  if (!mode) return true;
  const id = card.dataset.id || card.dataset.num || card.getAttribute('data-dex');
  const name = (card.querySelector('.pname') || {}).textContent || '';
  const d = id ? entryData(id) : null;
  const caught = !!(d && d.caught);
  const shiny = !!(d && d.shiny);
  const shadow = !!(d && d.shadow);
  const purified = !!(d && d.purified);
  const lucky = !!(d && d.lucky);
  switch (mode) {
    case 'missing_shiny': return caught && !shiny;
    case 'missing_shadow': return shiny && !shadow;
    case 'shadow_not_purified': return shadow && !purified;
    case 'not_lucky': return caught && !lucky;
    case 'needed_shadow': return !shadow;
    case 'forms': return /form|alolan|galarian|hisuian|paldean|\(/i.test(name);
    case 'costumes': return /hat|costume|outfit|style|fashion|cap/i.test(name) || !!(d && (d.costumeOwned || (d.costumes || []).length));
    case 'backgrounds': return card.classList.contains('bgd') || card.classList.contains('bgtile') || card.classList.contains('bgcard');
    default: return true;
  }
}
function applyQuickFilter() {
  const mode = currentQF();
  const grid = $('#grid');
  if (!grid) return;
  const cards = grid.querySelectorAll('.card');
  let shown = 0;
  cards.forEach(c => {
    const ok = cardMatchesFilter(c, mode);
    c.style.display = ok ? '' : 'none';
    if (ok) shown++;
  });
  let note = $('#qfNote');
  if (!note) {
    note = document.createElement('div');
    note.id = 'qfNote';
    note.className = 'qfNote muted';
    grid.parentNode && grid.parentNode.insertBefore(note, grid);
  }
  note.textContent = mode ? `Quick filter · ${shown} shown` : '';
  note.hidden = !mode;
}

/* ========== 3) FRIEND COMPARE (51–57) ========== */
async function fetchTheirDex(userId) {
  const c = window.__pdxSb;
  if (!c || !userId) return { error: 'Not signed in / no client' };
  const { data, error } = await c.from('cloud_dex').select('dex,trade').eq('user_id', userId).maybeSingle();
  if (error) return { error: error.message };
  return { dex: (data && data.dex) || {}, trade: (data && data.trade) || {} };
}

function listSpecies(ids, limit = 80) {
  const p = P();
  const names = [];
  for (const id of ids.slice(0, limit)) {
    const mon = p && p.pokemon && p.pokemon[id - 1];
    names.push(mon ? `#${id} ${mon.name}` : `#${id}`);
  }
  if (ids.length > limit) names.push(`… +${ids.length - limit} more`);
  return names;
}

function diffDex(mine, theirs) {
  const mineHave = [], theyHave = [], bothMissing = [];
  const max = 1025;
  for (let id = 1; id <= max; id++) {
    const m = !!(mine[id] || mine[String(id)] || {}).caught;
    const t = !!(theirs[id] || theirs[String(id)] || {}).caught;
    if (t && !m) theyHave.push(id);
    else if (m && !t) mineHave.push(id);
    else if (!m && !t) bothMissing.push(id);
  }
  return { theyHave, mineHave, bothMissing };
}

function diffFlag(mine, theirs, flag) {
  const out = [];
  for (let id = 1; id <= 1025; id++) {
    const m = !!(mine[id] || mine[String(id)] || {})[flag];
    const t = !!(theirs[id] || theirs[String(id)] || {})[flag];
    if (t && !m) out.push(id);
  }
  return out;
}

async function openCompare(username, userId) {
  const host = $('#socialView') || $('main');
  if (!host) return;
  const modal = document.createElement('div');
  modal.className = 'cmpModal';
  modal.innerHTML = `<div class="cmpSheet panel">
    <div class="xhead"><div><b>Compare with @${esc(username)}</b>
      <div class="muted">What they have that you don't — and what you can offer.</div></div>
      <button type="button" class="xbtn" id="cmpClose">Close</button></div>
    <div id="cmpBody" class="cmpBody"><div class="empty small"><i class="spin"></i> Loading…</div></div>
  </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener('click', e => { if (e.target === modal || e.target.id === 'cmpClose') close(); });

  const mine = (P() && P().data) || {};
  const res = await fetchTheirDex(userId);
  const body = $('#cmpBody');
  if (res.error || !res.dex || !Object.keys(res.dex).length) {
    body.innerHTML = `<div class="empty small">Couldn’t load their full dex${res.error ? ' (' + esc(res.error) + ')' : ''}.
      <div class="muted" style="margin-top:8px">They need a public profile and the site needs the <code>cloud_dex</code> public-read policy (run compare-dex.sql once).</div>
      <div style="margin-top:10px">You can still use <b>Matches</b> if they published trade lists.</div></div>`;
    return;
  }
  const d = diffDex(mine, res.dex);
  const shinyMiss = diffFlag(mine, res.dex, 'shiny');
  const shadowMiss = diffFlag(mine, res.dex, 'shadow');
  body.innerHTML = `
    <div class="cmpGrid">
      <div class="cmpCol">
        <h3>They have · you don’t <span class="cmpN">${d.theyHave.length}</span></h3>
        <div class="cmpList">${d.theyHave.length ? listSpecies(d.theyHave).map(s => `<div>${esc(s)}</div>`).join('') : '<div class="muted">None</div>'}</div>
      </div>
      <div class="cmpCol">
        <h3>You have · they don’t <span class="cmpN">${d.mineHave.length}</span></h3>
        <div class="cmpList">${d.mineHave.length ? listSpecies(d.mineHave).map(s => `<div>${esc(s)}</div>`).join('') : '<div class="muted">None</div>'}</div>
      </div>
    </div>
    <div class="cmpGrid" style="margin-top:12px">
      <div class="cmpCol">
        <h3>Their shinies you’re missing <span class="cmpN">${shinyMiss.length}</span></h3>
        <div class="cmpList">${shinyMiss.length ? listSpecies(shinyMiss, 40).map(s => `<div>${esc(s)}</div>`).join('') : '<div class="muted">None</div>'}</div>
      </div>
      <div class="cmpCol">
        <h3>Their shadows you’re missing <span class="cmpN">${shadowMiss.length}</span></h3>
        <div class="cmpList">${shadowMiss.length ? listSpecies(shadowMiss, 40).map(s => `<div>${esc(s)}</div>`).join('') : '<div class="muted">None</div>'}</div>
      </div>
    </div>
    <p class="muted" style="margin-top:12px">Tip: publish your trade lists on Social so Matches can pair you automatically.</p>`;
}

/* Inject Compare button on profiles */
function injectCompareBtn() {
  const host = $('#profileHolder') || $('#socialView');
  if (!host || host.querySelector('#cmpBtn')) return;
  // find username + user id from profile shell
  const nameEl = host.querySelector('.profileName, .sugname, .spName, h1, .leftTopHolder');
  const back = host.querySelector('#profBack');
  // data attributes we may set
  const uid = host.dataset.uid || (host.querySelector('[data-uid]') || {}).dataset?.uid;
  const uname = host.dataset.username || (nameEl && nameEl.textContent || '').replace(/^@/, '').trim().split(/\s/)[0];
  if (!uname) return;
  const btn = document.createElement('button');
  btn.id = 'cmpBtn';
  btn.type = 'button';
  btn.className = 'xbtn primary';
  btn.textContent = 'Compare dex';
  btn.style.marginLeft = '8px';
  btn.onclick = async () => {
    let id = uid;
    if (!id && window.__pdxSb) {
      const { data } = await window.__pdxSb.from('trainer_cards').select('user_id,username').ilike('username', uname).limit(1).maybeSingle();
      id = data && data.user_id;
    }
    if (!id) return toast && toast('Could not find that trainer.');
    openCompare(uname, id);
  };
  if (back && back.parentNode) back.parentNode.insertBefore(btn, back.nextSibling);
  else host.prepend(btn);
}

/* Bridge: capture supabase client from chat when created */
const _orig = window.supabase;
function tryCapture() {
  // extras/chat keep client private; expose from chat form if possible
  document.addEventListener('pdx:sb', e => { if (e.detail) window.__pdxSb = e.detail; });
}

/* Observe profile opens + grid renders */
const mo = new MutationObserver(() => {
  injectCompareBtn();
  applyQuickFilter();
  enhanceCalc();
});
mo.observe(document.documentElement, { childList: true, subtree: true });

document.addEventListener('DOMContentLoaded', () => {
  paintQuickFilters();
  enhanceCalc();
  applyQuickFilter();
});
document.addEventListener('pdx:dex', () => setTimeout(applyQuickFilter, 50));
document.addEventListener('pdx:view', () => setTimeout(() => { paintQuickFilters(); enhanceCalc(); }, 80));

// Initial
setTimeout(() => { paintQuickFilters(); enhanceCalc(); applyQuickFilter(); }, 600);
setTimeout(() => { paintQuickFilters(); enhanceCalc(); }, 2000);

window.PDX_COMPARE = openCompare;
window.PDX_QUICK_FILTER = setQF;
})();
