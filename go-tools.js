/* go-tools.js — in-GO search strings, swipe gens, font size, share card, reduced motion */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.PDX || null;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};

function toast(m) {
  if (window.toast) return window.toast(m);
  try {
    const t = document.createElement('div');
    t.className = 'xtoastmsg'; t.textContent = m;
    const box = document.getElementById('xToast') || document.body;
    box.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  } catch {}
}

function modal(html) {
  const back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel goToolsSheet">${html}</div>`;
  document.body.appendChild(back);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) back.remove(); });
  return back;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copied'); } catch { toast('Copy failed'); }
    ta.remove();
    return false;
  }
}

/* ========== In-GO search string builder ========== */
const GEN_MAX = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
function genRange(g) {
  g = +g;
  const max = GEN_MAX[g - 1];
  const min = g === 1 ? 1 : GEN_MAX[g - 2] + 1;
  return { min, max };
}
function missingIds(mode) {
  const p = P(); if (!p || !p.data) return [];
  const out = [];
  for (let id = 1; id <= 1025; id++) {
    const d = p.data[id] || p.data[String(id)] || {};
    if (mode === 'shiny') { if (!d.shiny) out.push(id); }
    else if (mode === 'shadow') { if (!d.shadow && (!p.shadowAvail || p.shadowAvail(id))) out.push(id); }
    else if (mode === 'caught') { if (!d.caught) out.push(id); }
    else if (mode === 'lucky') { if (d.caught && !d.lucky) out.push(id); }
  }
  return out;
}
/** Build GO search strings. GO supports ranges like 1-151 and OR with commas. */
function buildSearchString(ids, limit = 60) {
  if (!ids.length) return '';
  ids = [...ids].sort((a, b) => a - b).slice(0, limit);
  // compress consecutive into ranges
  const parts = [];
  let a = ids[0], b = ids[0];
  for (let i = 1; i <= ids.length; i++) {
    const n = ids[i];
    if (n === b + 1) { b = n; continue; }
    parts.push(a === b ? String(a) : a + '-' + b);
    a = b = n;
  }
  return parts.join(',');
}
function openSearchBuilder() {
  const back = modal(`<div class="xhead"><div><b>🔎 In-GO search string</b>
    <div class="muted">Copy into Pokémon GO’s search box</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="goSB">
      <label>What to find
        <select id="goMode">
          <option value="caught">Missing from dex</option>
          <option value="shiny">Missing shinies</option>
          <option value="shadow">Missing shadows</option>
          <option value="lucky">Owned · not lucky</option>
        </select>
      </label>
      <label>Limit (GO search has length limits)
        <input id="goLimit" type="number" min="10" max="200" value="50">
      </label>
      <textarea id="goOut" rows="4" readonly placeholder="Select options…"></textarea>
      <div class="xactions">
        <button type="button" class="xbtn primary" id="goBuild">Build</button>
        <button type="button" class="xbtn" id="goCopy">Copy</button>
      </div>
      <p class="muted" style="font-size:12px">Tip: paste in GO, then refine with <code>shiny</code>, <code>shadow</code>, etc.</p>
    </div>`);
  const run = () => {
    const mode = $('#goMode', back).value;
    const limit = Math.max(10, Math.min(200, +$('#goLimit', back).value || 50));
    const ids = missingIds(mode);
    const str = buildSearchString(ids, limit);
    $('#goOut', back).value = str || '(nothing missing in this category)';
    $('#goOut', back).dataset.count = String(ids.length);
  };
  $('#goBuild', back).onclick = run;
  $('#goCopy', back).onclick = () => copyText($('#goOut', back).value || '');
  $('#goMode', back).onchange = run;
  run();
}

/* ========== Swipe gens (mobile) ========== */
function bindSwipeGens() {
  const grid = $('#grid');
  if (!grid || grid.dataset.swipeBound) return;
  grid.dataset.swipeBound = '1';
  let x0 = 0, y0 = 0;
  grid.addEventListener('touchstart', e => {
    if (!e.touches[0]) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  grid.addEventListener('touchend', e => {
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy)) return;
    const sel = $('#generation');
    if (!sel) return;
    const opts = [...sel.options];
    let i = sel.selectedIndex;
    if (dx < 0) i = Math.min(opts.length - 1, i + 1);
    else i = Math.max(0, i - 1);
    if (i === sel.selectedIndex) return;
    sel.selectedIndex = i;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    toast(opts[i].textContent);
  }, { passive: true });
}

/* ========== Font size ========== */
function applyFont() {
  const n = store.get('pdx.fontScale') || '100';
  document.documentElement.style.setProperty('--font-scale', (n / 100).toFixed(2));
  document.documentElement.style.fontSize = (16 * (n / 100)).toFixed(1) + 'px';
}
function openFontSize() {
  const cur = store.get('pdx.fontScale') || '100';
  const back = modal(`<div class="xhead"><div><b>🔤 Font size</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="fontRow">
      <input type="range" id="fontRange" min="85" max="130" step="5" value="${esc(cur)}">
      <b id="fontVal">${esc(cur)}%</b>
    </div>
    <button type="button" class="xbtn" id="fontReset">Reset 100%</button>`);
  const rng = $('#fontRange', back);
  const val = $('#fontVal', back);
  rng.oninput = () => {
    val.textContent = rng.value + '%';
    store.set('pdx.fontScale', rng.value);
    applyFont();
  };
  $('#fontReset', back).onclick = () => {
    store.set('pdx.fontScale', '100');
    rng.value = 100; val.textContent = '100%';
    applyFont();
  };
}
applyFont();

/* ========== Reduced motion ========== */
function applyMotion() {
  document.body.classList.toggle('reducedMotion', store.get('pdx.reducedMotion') === '1');
}
function toggleMotion() {
  store.set('pdx.reducedMotion', store.get('pdx.reducedMotion') === '1' ? '0' : '1');
  applyMotion();
  toast(store.get('pdx.reducedMotion') === '1' ? 'Reduced motion on' : 'Animations on');
  const b = $('#uxMotion'); if (b) b.classList.toggle('on', store.get('pdx.reducedMotion') === '1');
}
applyMotion();

/* ========== Share completion card ========== */
function openShareCard() {
  const p = P();
  if (!p) return toast('Dex not ready');
  const s = p.summary ? p.summary() : { caught: 0, total: 1025, pct: 0, shiny: 0 };
  const name = (window.PDX_USER && window.PDX_USER.username) || 'Trainer';
  const back = modal(`<div class="xhead"><div><b>🖼️ Share card</b><div class="muted">Download a progress image</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <canvas id="shareCanvas" width="720" height="420" style="width:100%;border-radius:12px;background:#0b121c"></canvas>
    <div class="xactions" style="margin-top:12px">
      <button type="button" class="xbtn primary" id="shareDl">Download PNG</button>
    </div>`);
  const c = $('#shareCanvas', back);
  const ctx = c.getContext('2d');
  // background
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(0, 0, 720, 420);
  const grd = ctx.createLinearGradient(0, 0, 720, 420);
  grd.addColorStop(0, '#15293a');
  grd.addColorStop(1, '#0a0a12');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 720, 420);
  ctx.strokeStyle = '#287c98';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 672, 372);
  ctx.fillStyle = '#b9f4ff';
  ctx.font = '700 28px Oxanium, system-ui, sans-serif';
  ctx.fillText('GO Pokédex Tracker', 48, 80);
  ctx.fillStyle = '#f1f1f6';
  ctx.font = '600 36px Oxanium, system-ui, sans-serif';
  ctx.fillText('@' + name, 48, 130);
  ctx.fillStyle = '#8b8b9e';
  ctx.font = '400 18px Oxanium, system-ui, sans-serif';
  ctx.fillText('Living dex progress', 48, 165);
  ctx.fillStyle = '#f1f1f6';
  ctx.font = '700 64px Oxanium, system-ui, sans-serif';
  ctx.fillText((s.pct || 0).toFixed(1) + '%', 48, 250);
  ctx.font = '600 22px Oxanium, system-ui, sans-serif';
  ctx.fillStyle = '#b9f4ff';
  ctx.fillText(`${s.caught || 0} / ${s.total || 0} registered`, 48, 295);
  ctx.fillText(`${s.shiny || 0} shinies`, 48, 330);
  ctx.fillStyle = '#8b8b9e';
  ctx.font = '400 14px Oxanium, system-ui, sans-serif';
  ctx.fillText('pokedex.world', 48, 370);
  $('#shareDl', back).onclick = () => {
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = 'pokedex-progress.png';
    a.click();
  };
}

/* ========== Toolbar ========== */
function ensureTools() {
  if ($('#goToolsNav')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const wrap = document.createElement('span');
  wrap.id = 'goToolsNav';
  wrap.className = 'siteExtraNav';
  wrap.innerHTML = `
    <button type="button" class="viewbtn" id="btnGoSearch" title="In-GO search string">🔎 GO search</button>
    <button type="button" class="viewbtn" id="btnShare" title="Share progress card">🖼️ Share</button>
    <button type="button" class="viewbtn" id="btnFont" title="Font size">🔤</button>`;
  tools.insertBefore(wrap, tools.firstChild);
  $('#btnGoSearch').onclick = openSearchBuilder;
  $('#btnShare').onclick = openShareCard;
  $('#btnFont').onclick = openFontSize;

  // motion toggle next to UX buttons
  if (!$('#uxMotion')) {
    const box = $('#uxToggles');
    if (box) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'uxbtn'; b.id = 'uxMotion';
      b.title = 'Reduced motion'; b.textContent = 'Motion';
      b.classList.toggle('on', store.get('pdx.reducedMotion') === '1');
      b.onclick = toggleMotion;
      box.appendChild(b);
    }
  }
}
document.addEventListener('DOMContentLoaded', () => { ensureTools(); bindSwipeGens(); });
setTimeout(() => { ensureTools(); bindSwipeGens(); }, 800);
setTimeout(bindSwipeGens, 2500);

const mo = new MutationObserver(() => { ensureTools(); bindSwipeGens(); });
mo.observe(document.documentElement, { childList: true, subtree: true });

window.PDX_GO_SEARCH = openSearchBuilder;
window.PDX_SHARE_CARD = openShareCard;
})();
