/* accounts-tools.js — recent searches, compact chat, date stamps */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEX_KEY = 'goPokedexTracker.v1';
const SEARCH_KEY = 'pdx.recentSearches';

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

/* boot */
document.addEventListener('DOMContentLoaded', () => {
  bindSearch();
  applyCompact();
  setTimeout(ensureCompactBtn, 0);
});
setTimeout(() => { bindSearch(); applyCompact(); ensureCompactBtn(); }, 0);
setTimeout(() => { bindSearch(); }, 0);

const mo = new MutationObserver(() => {
  bindSearch();
  ensureCompactBtn();
});
mo.observe(document.documentElement, { childList: true, subtree: true });
})();
