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

/* ========== Recent searches (disabled) ========== */
function recentSearches() { return []; }
function pushSearch() {}
function paintRecent() {
  try {
    localStorage.removeItem(SEARCH_KEY);
    const bar = document.getElementById('recentSearches');
    if (bar) bar.remove();
    document.querySelectorAll('.qfChip,.recentSearches').forEach(n => n.remove());
  } catch {}
}
function bindSearch() {
  paintRecent();
  // do not bind pushSearch — recent search chips removed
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


/* recent search chips disabled */
(function(){
  try {
    const kill = () => { const b = document.getElementById('recentSearches'); if (b) b.remove(); };
    kill();
    document.addEventListener('DOMContentLoaded', kill);
    setInterval(kill, 2000);
  } catch {}
})();
