/* accounts-tools.js — multi-account switcher, pins, recent searches, compact chat, date stamps */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEX_KEY = 'goPokedexTracker.v1';
const ACC_KEY = 'pdx.accounts';
const ACTIVE_KEY = 'pdx.activeAccount';
const PIN_KEY = 'pdx.pins';
const SEARCH_KEY = 'pdx.recentSearches';
const DATES_KEY = 'pdx.dates'; // { accountId: { speciesId: { caught?: iso, shiny?: iso } } }

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  json(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } },
  save(k, v) { store.set(k, JSON.stringify(v)); }
};

/* ========== Multi-account ========== */
function accounts() {
  let list = store.json(ACC_KEY, null);
  if (!list || !list.length) {
    list = [{ id: 'main', label: 'Main', key: DEX_KEY }];
    store.save(ACC_KEY, list);
  }
  return list;
}
function activeId() { return store.get(ACTIVE_KEY) || 'main'; }
function activeAccount() {
  return accounts().find(a => a.id === activeId()) || accounts()[0];
}
function dexKeyFor(acc) {
  return acc.id === 'main' ? DEX_KEY : DEX_KEY + '.' + acc.id;
}

function switchAccount(id) {
  const list = accounts();
  const next = list.find(a => a.id === id);
  if (!next) return;
  const p = window.PDX;
  if (!p) return alert('Dex not ready yet');
  const cur = activeAccount();
  // Snapshot main KEY so setData on an alt cannot wipe Main
  let mainSnap = null;
  try { mainSnap = localStorage.getItem(DEX_KEY); } catch {}
  try {
    const curData = p.data || {};
    localStorage.setItem(dexKeyFor(cur), JSON.stringify(curData));
    if (cur.id === 'main') localStorage.setItem(DEX_KEY, JSON.stringify(curData));
  } catch {}
  store.set(ACTIVE_KEY, id);
  let data = {};
  try { data = JSON.parse(localStorage.getItem(dexKeyFor(next)) || '{}'); } catch { data = {}; }
  if (typeof p.setData === 'function') p.setData(data);
  // setData always writes goPokedexTracker.v1 — restore Main if we loaded an alt
  try {
    localStorage.setItem(dexKeyFor(next), JSON.stringify(data));
    if (next.id !== 'main' && mainSnap != null) localStorage.setItem(DEX_KEY, mainSnap);
  } catch {}
  paintAccountChip();
  document.dispatchEvent(new Event('pdx:dex'));
  toast('Switched to ' + next.label);
}

function toast(msg) {
  if (window.toast) return window.toast(msg);
  console.log(msg);
}

function addAccount() {
  const label = prompt('Name this account (e.g. Alt, Rural, Kid)', 'Alt');
  if (!label) return;
  const list = accounts();
  const id = 'acc_' + Date.now().toString(36);
  list.push({ id, label: String(label).slice(0, 24) });
  store.save(ACC_KEY, list);
  // start with empty dex
  localStorage.setItem(dexKeyFor({ id }), '{}');
  switchAccount(id);
}

function renameAccount() {
  const cur = activeAccount();
  const label = prompt('Rename account', cur.label);
  if (!label) return;
  const list = accounts();
  const a = list.find(x => x.id === cur.id);
  if (a) { a.label = String(label).slice(0, 24); store.save(ACC_KEY, list); paintAccountChip(); }
}

function deleteAccount() {
  const cur = activeAccount();
  if (cur.id === 'main') return alert('You can’t delete the Main account.');
  if (!confirm('Delete account “' + cur.label + '” and its local dex data?')) return;
  let list = accounts().filter(a => a.id !== cur.id);
  store.save(ACC_KEY, list);
  try { localStorage.removeItem(dexKeyFor(cur)); } catch {}
  switchAccount('main');
}

function isSiteOwner() {
  try {
    const u = window.PDX_USER;
    return !!(u && (u.is_owner || u.username === 'cas'));
  } catch { return false; }
}
function paintAccountChip() {
  // Multi-account is owner-only — hidden for everyone else
  if (!isSiteOwner()) {
    const chip = $('#accChip');
    if (chip) { chip.innerHTML = ''; chip.hidden = true; }
    return;
  }
  let chip = $('#accChip');
  if (!chip) {
    const hdr = document.querySelector('header');
    if (!hdr) return;
    chip = document.createElement('div');
    chip.id = 'accChip';
    chip.className = 'accChip';
    const tools = $('#uxToggles') || $('#donateBtn') || hdr;
    if (tools && tools.parentNode === hdr) hdr.insertBefore(chip, tools);
    else hdr.appendChild(chip);
  }
  chip.hidden = false;
  const cur = activeAccount();
  const list = accounts();
  // Fill the reserved slot in place — never moves neighbouring header buttons
  chip.innerHTML = `
    <label class="accLab">Account
      <select id="accSel" aria-label="Active account">${list.map(a =>
        `<option value="${esc(a.id)}" ${a.id === cur.id ? 'selected' : ''}>${esc(a.label)}</option>`
      ).join('')}</select>
    </label>
    <button type="button" class="uxbtn" id="accAdd" title="Add account">+</button>
    <button type="button" class="uxbtn" id="accRen" title="Rename">✎</button>
    <button type="button" class="uxbtn" id="accDel" title="Delete">✕</button>`;
  $('#accSel').onchange = e => switchAccount(e.target.value);
  $('#accAdd').onclick = addAccount;
  $('#accRen').onclick = renameAccount;
  $('#accDel').onclick = deleteAccount;
}

/* On first load, if active is alt, load that data */
function bootAccount() {
  const cur = activeAccount();
  if (cur.id === 'main') return paintAccountChip();
  const p = window.PDX;
  if (!p) return setTimeout(bootAccount, 400);
  try {
    const data = JSON.parse(localStorage.getItem(dexKeyFor(cur)) || '{}');
    if (typeof p.setData === 'function') p.setData(data);
  } catch {}
  paintAccountChip();
}

/* ========== Pins ========== */
function pins() { return store.json(PIN_KEY + '.' + activeId(), []); }
function savePins(arr) { store.save(PIN_KEY + '.' + activeId(), arr.slice(0, 40)); }
function togglePin(id) {
  id = +id;
  let p = pins();
  if (p.includes(id)) p = p.filter(x => x !== id);
  else p.unshift(id);
  savePins(p);
  applyPins();
}
function applyPins() {
  const p = new Set(pins());
  document.querySelectorAll('#grid .card').forEach(c => {
    const id = +(c.dataset.id || c.dataset.num || 0);
    c.classList.toggle('pinned', p.has(id));
    let btn = c.querySelector('.pinBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pinBtn';
      btn.title = 'Pin species';
      btn.onclick = e => { e.stopPropagation(); togglePin(id); };
      c.appendChild(btn);
    }
    btn.textContent = p.has(id) ? '★' : '☆';
    btn.title = p.has(id) ? 'Unpin species' : 'Pin species';
  });
  // move pinned to front once
  const grid = $('#grid');
  if (!grid || !p.size) return;
  const cards = [...grid.querySelectorAll('.card')];
  const pinned = cards.filter(c => p.has(+(c.dataset.id || 0)));
  const rest = cards.filter(c => !p.has(+(c.dataset.id || 0)));
  if (pinned.length) pinned.concat(rest).forEach(c => grid.appendChild(c));
}

/* ========== Recent searches ========== */
function recentSearches() { return store.json(SEARCH_KEY, []); }
function pushSearch(q) {
  q = String(q || '').trim();
  if (q.length < 2) return;
  let r = recentSearches().filter(x => x.toLowerCase() !== q.toLowerCase());
  r.unshift(q);
  store.save(SEARCH_KEY, r.slice(0, 12));
  paintRecent();
}
function paintRecent() {
  const search = $('#search');
  if (!search) return;
  let bar = $('#recentSearches');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'recentSearches';
    bar.className = 'recentSearches';
    search.parentNode && search.parentNode.appendChild(bar);
  }
  const r = recentSearches();
  bar.innerHTML = r.length
    ? r.map(q => `<button type="button" class="qfChip" data-q="${esc(q)}">${esc(q)}</button>`).join('')
    : '';
  bar.onclick = e => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    search.value = b.dataset.q;
    search.dispatchEvent(new Event('input', { bubbles: true }));
  };
}
function bindSearch() {
  const search = $('#search');
  if (!search || search.dataset.recentBound) return;
  search.dataset.recentBound = '1';
  let t = 0;
  search.addEventListener('change', () => pushSearch(search.value));
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter') pushSearch(search.value);
  });
  paintRecent();
}

/* ========== Compact chat ========== */
function applyCompact() {
  document.body.classList.toggle('compactChat', store.get('pdx.compactChat') === '1');
}
function ensureCompactBtn() {
  if ($('#uxCompact')) return;
  const box = $('#uxToggles');
  if (!box) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'uxbtn';
  b.id = 'uxCompact';
  b.title = 'Compact chat';
  b.textContent = 'Chat↕';
  b.onclick = () => {
    store.set('pdx.compactChat', store.get('pdx.compactChat') === '1' ? '0' : '1');
    applyCompact();
    b.classList.toggle('on', store.get('pdx.compactChat') === '1');
  };
  b.classList.toggle('on', store.get('pdx.compactChat') === '1');
  box.appendChild(b);
}

/* ========== Date stamps ========== */
function datesMap() {
  const all = store.json(DATES_KEY, {});
  const id = activeId();
  if (!all[id]) all[id] = {};
  return { all, map: all[id], id };
}
function stampDate(speciesId, kind) {
  const { all, map, id } = datesMap();
  if (!map[speciesId]) map[speciesId] = {};
  if (!map[speciesId][kind]) map[speciesId][kind] = new Date().toISOString().slice(0, 10);
  all[id] = map;
  store.save(DATES_KEY, all);
}
function paintDates() {
  const { map } = datesMap();
  document.querySelectorAll('#grid .card').forEach(c => {
    const id = +(c.dataset.id || 0);
    if (!id || !map[id]) return;
    let el = c.querySelector('.dateStamp');
    if (!el) {
      el = document.createElement('div');
      el.className = 'dateStamp';
      c.appendChild(el);
    }
    const bits = [];
    if (map[id].caught) bits.push('✓ ' + map[id].caught);
    if (map[id].shiny) bits.push('✨ ' + map[id].shiny);
    el.textContent = bits.join(' · ');
  });
}
// When a checkbox-like toggle happens on cards, stamp dates
document.addEventListener('change', e => {
  const t = e.target;
  if (!t || !t.closest) return;
  const card = t.closest('#grid .card');
  if (!card) return;
  const id = +(card.dataset.id || 0);
  if (!id) return;
  // Heuristic: if checked, stamp
  if (t.type === 'checkbox' && t.checked) {
    const lab = (t.name || t.className || t.id || '').toLowerCase();
    if (/shiny/.test(lab)) stampDate(id, 'shiny');
    else stampDate(id, 'caught');
    paintDates();
  }
});
document.addEventListener('pdx:dex', () => {
  setTimeout(() => { applyPins(); paintDates(); }, 80);
});

/* boot */
document.addEventListener('DOMContentLoaded', () => {
  bootAccount();
  bindSearch();
  applyCompact();
  setTimeout(ensureCompactBtn, 600);
});
setTimeout(() => { bootAccount(); bindSearch(); applyCompact(); ensureCompactBtn(); applyPins(); paintDates(); }, 1200);
setTimeout(() => { applyPins(); paintDates(); bindSearch(); }, 3000);

const mo = new MutationObserver(() => {
  applyPins();
  paintDates();
  bindSearch();
  ensureCompactBtn();
});
mo.observe(document.documentElement, { childList: true, subtree: true });
})();
