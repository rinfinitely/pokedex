/* accounts-tools.js — recent searches, compact chat, date stamps */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEX_KEY = 'goPokedexTracker.v1';
const SEARCH_KEY = 'pdx.recentSearches';
const DATES_KEY = 'pdx.dates'; // { accountId: { speciesId: { caught?: iso, shiny?: iso } } }

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  json(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } },
  save(k, v) { store.set(k, JSON.stringify(v)); }
};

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

function activeId() { return 'main'; }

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
  setTimeout(() => { paintDates(); }, 80);
});

/* boot */
document.addEventListener('DOMContentLoaded', () => {
  bindSearch();
  applyCompact();
  setTimeout(ensureCompactBtn, 600);
});
setTimeout(() => { bindSearch(); applyCompact(); ensureCompactBtn(); paintDates(); }, 1200);
setTimeout(() => { paintDates(); bindSearch(); }, 3000);

const mo = new MutationObserver(() => {

  paintDates();
  bindSearch();
  ensureCompactBtn();
});
mo.observe(document.documentElement, { childList: true, subtree: true });
})();
