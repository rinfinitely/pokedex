/* pack-next.js — remaining want-list batch */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.PDX || null;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  json(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } },
  save(k, v) { store.set(k, JSON.stringify(v)); }
};
function toast(m) {
  if (window.toast) return window.toast(m);
  try {
    const t = document.createElement('div'); t.className = 'xtoastmsg'; t.textContent = m;
    (document.getElementById('xToast') || document.body).appendChild(t);
    setTimeout(() => t.remove(), 2800);
  } catch {}
}
function modal(html) {
  const back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel packNextSheet">${html}</div>`;
  document.body.appendChild(back);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) back.remove(); });
  return back;
}

/* 1. Full local backup export / import */
function openBackup() {
  const dex = localStorage.getItem('goPokedexTracker.v1') || '{}';
  const trade = localStorage.getItem('goPokedexTracker.trade.v1') || localStorage.getItem('goPokeTrade') || '{}';
  const pack = {
    v: 1,
    at: new Date().toISOString(),
    dex: JSON.parse(dex),
    trade: (() => { try { return JSON.parse(trade); } catch { return {}; } })(),
    notes: store.json('pdx.speciesNotes', {}),
    pins: store.json('pdx.pins.main', []),
    accounts: store.json('pdx.accounts', []),
  };
  const back = modal(`<div class="xhead"><div><b>💾 Backup</b><div class="muted">Export or restore this browser’s data</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="xactions">
      <button type="button" class="xbtn primary" id="bkDl">Download JSON</button>
      <label class="xbtn" style="display:inline-block;cursor:pointer">Import JSON
        <input type="file" id="bkFile" accept="application/json,.json" hidden>
      </label>
    </div>
    <p class="muted" style="margin-top:10px;font-size:12px">Import replaces local dex/trade/notes on this device. Cloud sync still uses your account save.</p>`);
  $('#bkDl', back).onclick = () => {
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pokedex-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
  };
  $('#bkFile', back).onchange = async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.dex) localStorage.setItem('goPokedexTracker.v1', JSON.stringify(data.dex));
      if (data.trade) {
        try { localStorage.setItem('goPokedexTracker.trade.v1', JSON.stringify(data.trade)); } catch {}
      }
      if (data.notes) store.save('pdx.speciesNotes', data.notes);
      if (window.PDX && window.PDX.setData && data.dex) window.PDX.setData(data.dex);
      if (window.PDX && window.PDX.setTrade && data.trade) window.PDX.setTrade(data.trade);
      toast('Backup restored — reloading…');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast('Invalid backup file');
    }
  };
}

/* 2. Species notes */
function notesMap() { return store.json('pdx.speciesNotes', {}); }
function openNoteFor(id) {
  const all = notesMap();
  const cur = all[id] || '';
  const p = P();
  const name = p && p.pokemon && p.pokemon[id - 1] ? p.pokemon[id - 1].name : '#' + id;
  const back = modal(`<div class="xhead"><div><b>📝 Note · ${esc(name)}</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <textarea id="noteBody" rows="5" maxlength="500" placeholder="IVs, location, trade plans…">${esc(cur)}</textarea>
    <div class="xactions"><button type="button" class="xbtn primary" id="noteSave">Save</button>
    <button type="button" class="xbtn" id="noteClear">Clear</button></div>`);
  $('#noteSave', back).onclick = () => {
    const v = $('#noteBody', back).value.trim();
    const all = notesMap();
    if (v) all[id] = v; else delete all[id];
    store.save('pdx.speciesNotes', all);
    toast('Note saved');
    back.remove();
    paintNoteMarkers();
  };
  $('#noteClear', back).onclick = () => {
    const all = notesMap(); delete all[id];
    store.save('pdx.speciesNotes', all);
    back.remove(); paintNoteMarkers();
  };
}
function paintNoteMarkers() {
  const all = notesMap();
  $$('#grid .card').forEach(c => {
    const id = +(c.dataset.id || 0);
    let b = c.querySelector('.noteBtn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'noteBtn'; b.title = 'Species note';
      b.onclick = e => { e.stopPropagation(); openNoteFor(id); };
      c.appendChild(b);
    }
    const want = all[id] ? '📝' : '＋';
    if (b.textContent !== want) b.textContent = want;
    b.classList.toggle('has', !!all[id]);
  });
}
document.addEventListener('pdx:dex', () => setTimeout(paintNoteMarkers, 100));

/* 3. Keyboard shortcuts help */
function openShortcuts() {
  modal(`<div class="xhead"><div><b>⌨️ Shortcuts</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="scGrid">
      <div><kbd>/</kbd></div><div>Focus search</div>
      <div><kbd>g</kbd> then <kbd>1–9</kbd></div><div>Jump generation</div>
      <div><kbd>?</kbd></div><div>This help</div>
      <div><kbd>Esc</kbd></div><div>Close modal / clear reply</div>
      <div><kbd>b</kbd></div><div>Backup panel</div>
      <div><kbd>n</kbd></div><div>Notes on focused card (click card first)</div>
    </div>`);
}
document.addEventListener('keydown', e => {
  if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
  if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const s = $('#search'); if (s) { s.focus(); s.select(); }
  }
  if (e.key === '?') openShortcuts();
  if (e.key === 'b' && !e.ctrlKey) openBackup();
  if (e.key >= '1' && e.key <= '9' && window.__pdxGenChord) {
    const sel = $('#generation');
    if (sel) {
      const opt = [...sel.options].find(o => o.value === e.key);
      if (opt) { sel.value = e.key; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    window.__pdxGenChord = false;
  }
  if (e.key === 'g') window.__pdxGenChord = true;
});

/* 4. Type chart quick ref */
const TYPES = ['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'];
const SE = {
  Fire: ['Grass','Ice','Bug','Steel'], Water: ['Fire','Ground','Rock'], Electric: ['Water','Flying'],
  Grass: ['Water','Ground','Rock'], Ice: ['Grass','Ground','Flying','Dragon'], Fighting: ['Normal','Ice','Rock','Dark','Steel'],
  Poison: ['Grass','Fairy'], Ground: ['Fire','Electric','Poison','Rock','Steel'], Flying: ['Grass','Fighting','Bug'],
  Psychic: ['Fighting','Poison'], Bug: ['Grass','Psychic','Dark'], Rock: ['Fire','Ice','Flying','Bug'],
  Ghost: ['Psychic','Ghost'], Dragon: ['Dragon'], Dark: ['Psychic','Ghost'], Steel: ['Ice','Rock','Fairy'], Fairy: ['Fighting','Dragon','Dark']
};
function openTypeChart() {
  modal(`<div class="xhead"><div><b>⚔️ Type chart (attacker)</b><div class="muted">Super-effective targets</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="typeChart">${TYPES.map(t =>
      `<div class="tcRow"><b class="t-${t.toLowerCase()}">${t}</b><span>${(SE[t]||['—']).join(', ')}</span></div>`
    ).join('')}</div>`);
}

/* 5. Stardust sink tracker */
function dustLog() { return store.json('pdx.stardustLog', []); }
function openDust() {
  const list = dustLog();
  const spent = list.reduce((a, x) => a + (x.n || 0), 0);
  const back = modal(`<div class="xhead"><div><b>✨ Stardust log</b><div class="muted">Spent (local): ${spent.toLocaleString()}</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <form id="dustForm" class="dustForm">
      <input name="n" type="number" min="1" placeholder="Amount" required>
      <input name="why" maxlength="60" placeholder="Why (power-up, trade…)" required>
      <button class="xbtn" type="submit">Add</button>
    </form>
    <div class="rsvList">${list.slice(0, 40).map((x, i) =>
      `<div class="rsvRow"><span>−${(x.n||0).toLocaleString()} · ${esc(x.why)}</span>
        <button type="button" class="xbtn sm" data-i="${i}">✕</button></div>`
    ).join('') || '<div class="empty small">No entries</div>'}</div>`);
  $('#dustForm', back).onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const list = dustLog();
    list.unshift({ n: +fd.get('n'), why: String(fd.get('why')), at: Date.now() });
    store.save('pdx.stardustLog', list.slice(0, 200));
    back.remove(); openDust();
  };
  $$('[data-i]', back).forEach(b => b.onclick = () => {
    const list = dustLog(); list.splice(+b.dataset.i, 1);
    store.save('pdx.stardustLog', list); back.remove(); openDust();
  });
}

/* 6. Sort missing first */
function applyMissingFirst() {
  document.body.classList.toggle('missingFirst', store.get('pdx.missingFirst') === '1');
  if (store.get('pdx.missingFirst') !== '1') return;
  const grid = $('#grid');
  if (!grid) return;
  const cards = [...grid.querySelectorAll('.card')];
  const miss = [], have = [];
  cards.forEach(c => {
    const on = c.classList.contains('owned') || c.classList.contains('caught') || c.dataset.owned === '1' ||
      !!c.querySelector('input[type=checkbox]:checked');
    (on ? have : miss).push(c);
  });
  const ordered = miss.concat(have);
  if (ordered.every((c, i) => c === cards[i])) return;
  ordered.forEach(c => grid.appendChild(c));
}
function toggleMissingFirst() {
  store.set('pdx.missingFirst', store.get('pdx.missingFirst') === '1' ? '0' : '1');
  applyMissingFirst();
  toast(store.get('pdx.missingFirst') === '1' ? 'Missing first' : 'Default order');
}

/* 7. Sticky filters */
function applyStickyFilters() {
  document.body.classList.toggle('stickyFilters', store.get('pdx.stickyFilters') === '1');
}
function toggleStickyFilters() {
  store.set('pdx.stickyFilters', store.get('pdx.stickyFilters') === '1' ? '0' : '1');
  applyStickyFilters();
}
applyStickyFilters();

/* 8. Sound toggle for alerts */
function applySound() {
  window.PDX_SOUND = store.get('pdx.sound') !== '0';
}
function toggleSound() {
  store.set('pdx.sound', store.get('pdx.sound') === '0' ? '1' : '0');
  applySound();
  toast(window.PDX_SOUND ? 'Sounds on' : 'Sounds muted');
}
applySound();

/* 9. Card frame cosmetic */
function applyFrame() {
  document.body.classList.remove('frame-gold', 'frame-aurora', 'frame-mono');
  const f = store.get('pdx.cardFrame') || '';
  if (f) document.body.classList.add('frame-' + f);
}
function openFrames() {
  const cur = store.get('pdx.cardFrame') || '';
  const back = modal(`<div class="xhead"><div><b>🖼️ Card frames</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="framePick">
      ${[['','Default'],['gold','Gold'],['aurora','Aurora'],['mono','Mono']].map(([id, lab]) =>
        `<button type="button" class="xbtn ${cur===id?'on':''}" data-f="${id}">${lab}</button>`
      ).join('')}
    </div>`);
  $$('[data-f]', back).forEach(b => b.onclick = () => {
    store.set('pdx.cardFrame', b.dataset.f || '');
    applyFrame();
    back.remove();
  });
}
applyFrame();

/* 10. Confetti on 100% */
function confetti() {
  if (store.get('pdx.reducedMotion') === '1') return;
  const box = document.createElement('div');
  box.className = 'confettiBox';
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('i');
    s.style.left = Math.random() * 100 + '%';
    s.style.animationDelay = (Math.random() * 1.2) + 's';
    s.style.background = ['#fbbf24','#38bdf8','#a78bfa','#4ade80','#f87171'][i % 5];
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3000);
}
let hit100 = store.get('pdx.hit100') === '1';
document.addEventListener('pdx:dex', () => {
  const p = P(); if (!p || !p.summary) return;
  const pct = p.summary().pct || 0;
  if (pct >= 100 && !hit100) {
    hit100 = true;
    store.set('pdx.hit100', '1');
    confetti();
    toast('🏆 100% Pokédex!');
  }
});

/* 11. Community Day pin (local) */
function openCDPin() {
  const cur = store.get('pdx.cdPin') || '';
  const back = modal(`<div class="xhead"><div><b>📅 Community Day pin</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <input id="cdName" maxlength="40" placeholder="Featured species" value="${esc(cur)}" style="width:100%;margin:8px 0;padding:10px;border-radius:9px;border:1px solid var(--line);background:#0e1722;color:var(--text);font:inherit">
    <button type="button" class="xbtn primary" id="cdSave">Save</button>`);
  $('#cdSave', back).onclick = () => {
    store.set('pdx.cdPin', $('#cdName', back).value.trim());
    paintCDPin();
    back.remove();
  };
}
function paintCDPin() {
  const v = store.get('pdx.cdPin');
  let el = $('#cdPinBar');
  if (!v) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'cdPinBar';
    el.className = 'cdPinBar';
    const main = document.querySelector('main') || document.body;
    main.insertBefore(el, main.firstChild);
  }
  el.innerHTML = `📅 Community Day focus: <b>${esc(v)}</b>`;
}
paintCDPin();

/* 12. Buddy distance quick ref */
function openBuddy() {
  modal(`<div class="xhead"><div><b>🍬 Buddy candy distance</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="buddyRef">
      <div><b>1 km</b><span>Most common / early evolutions</span></div>
      <div><b>3 km</b><span>Many mid-stage / regional</span></div>
      <div><b>5 km</b><span>Fossils, babies, some rare</span></div>
      <div><b>20 km</b><span>Legendaries &amp; most Mythicals</span></div>
    </div>
    <p class="muted" style="font-size:12px;margin-top:8px">Exact values vary by species — check in-game buddy screen.</p>`);
}

/* 13. Export missing list as text */
function openMissingExport() {
  const p = P();
  if (!p || !p.data || !p.pokemon) return toast('Dex not ready');
  const miss = [];
  for (let i = 1; i <= 1025; i++) {
    const d = p.data[i] || p.data[String(i)];
    if (!d || !d.caught) miss.push(`#${i} ${p.pokemon[i - 1] ? p.pokemon[i - 1].name : ''}`);
  }
  const text = miss.join('\n');
  const back = modal(`<div class="xhead"><div><b>📤 Missing list</b><div class="muted">${miss.length} species</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <textarea rows="12" readonly style="width:100%;font:12px/1.4 ui-monospace,monospace;background:#0e1722;color:var(--text);border:1px solid var(--line);border-radius:9px;padding:10px">${esc(text)}</textarea>
    <button type="button" class="xbtn primary" id="missCopy" style="margin-top:8px">Copy all</button>`);
  $('#missCopy', back).onclick = async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy failed'); }
  };
}

/* 14. Language — handled by i18n.js (full site translation). Kept as a thin shim so the 🌐 nav button still works. */
function applyLang() {}
function openLang() { if (window.PDX_I18N) window.PDX_I18N.openPicker(); }

/* 15. Soft-ban / action disclaimer */
function openSafety() {
  modal(`<div class="xhead"><div><b>⚠️ Account safety</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <ul class="p20List">
      <li>Never share your PTC / Google password</li>
      <li>Avoid third-party maps that require login</li>
      <li>This site never asks for your Pokémon GO password</li>
      <li>Report scammers with 🚨</li>
    </ul>`);
}

/* Nav */
function ensureNav() {
  if ($('#packNextNav')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const wrap = document.createElement('span');
  wrap.id = 'packNextNav';
  wrap.className = 'siteExtraNav';
  wrap.innerHTML = `
    <button type="button" class="viewbtn" id="pnBackup" title="Backup">💾</button>
    <button type="button" class="viewbtn" id="pnTypes" title="Type chart">⚔️</button>
    <button type="button" class="viewbtn" id="pnDust" title="Stardust log">✨</button>
    <button type="button" class="viewbtn" id="pnBuddy" title="Buddy distances">🍬</button>
    <button type="button" class="viewbtn" id="pnMiss" title="Export missing">📤</button>
    <button type="button" class="viewbtn" id="pnKeys" title="Shortcuts">⌨️</button>
    <button type="button" class="viewbtn" id="pnCD" title="Community Day pin">📅</button>
    <button type="button" class="viewbtn" id="pnLang" title="Language">🌐</button>
    <button type="button" class="viewbtn" id="pnSafe" title="Safety">⚠️</button>
    <button type="button" class="viewbtn" id="pnFrame" title="Card frames">🖼️</button>`;
  tools.insertBefore(wrap, tools.firstChild);
  $('#pnBackup').onclick = openBackup;
  $('#pnTypes').onclick = openTypeChart;
  $('#pnDust').onclick = openDust;
  $('#pnBuddy').onclick = openBuddy;
  $('#pnMiss').onclick = openMissingExport;
  $('#pnKeys').onclick = openShortcuts;
  $('#pnCD').onclick = openCDPin;
  $('#pnLang').onclick = openLang;
  $('#pnSafe').onclick = openSafety;
  $('#pnFrame').onclick = openFrames;

  const box = $('#uxToggles');
  if (box && !$('#uxMissFirst')) {
    const mk = (id, lab, title, fn, on) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = id; b.className = 'uxbtn' + (on ? ' on' : '');
      b.textContent = lab; b.title = title;
      b.onclick = () => { fn(); b.classList.toggle('on'); };
      box.appendChild(b);
    };
    mk('uxMissFirst', 'Missing↑', 'Sort missing first', toggleMissingFirst, store.get('pdx.missingFirst') === '1');
    mk('uxSticky', 'Sticky', 'Sticky filters', toggleStickyFilters, store.get('pdx.stickyFilters') === '1');
    mk('uxSound', '🔊', 'Alert sounds', toggleSound, store.get('pdx.sound') !== '0');
  }
}
document.addEventListener('DOMContentLoaded', () => { ensureNav(); paintNoteMarkers(); });
setTimeout(() => { ensureNav(); paintNoteMarkers(); applyMissingFirst(); }, 900);
setTimeout(paintNoteMarkers, 2500);

let moTimer = 0;
const mo = new MutationObserver(() => {
  if (moTimer) return;
  moTimer = setTimeout(() => {
    moTimer = 0;
    mo.disconnect();            // our own DOM edits must not re-trigger us (that was an infinite loop)
    try { ensureNav(); paintNoteMarkers(); applyMissingFirst(); } catch (e) { console.warn('[pack-next]', e); }
    mo.observe(document.documentElement, { childList: true, subtree: true });
    mo.takeRecords();
  }, 250);
});
mo.observe(document.documentElement, { childList: true, subtree: true });
})();
