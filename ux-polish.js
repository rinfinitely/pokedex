/* ux-polish.js — OLED theme, focus mode, profile title/level display, event presets */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};

/* ---- OLED + Focus mode ---- */
function applyUx() {
  document.body.classList.toggle('oled', store.get('pdx.oled') === '1');
  document.body.classList.toggle('focusMode', store.get('pdx.focus') === '1');
}
function ensureUxToggles() {
  let wrap = $('#uxToggles');
  if (!wrap) {
    const hdr = document.querySelector('header');
    if (!hdr) return;
    wrap = document.createElement('div');
    wrap.id = 'uxToggles';
    wrap.className = 'uxToggles';
    wrap.innerHTML = `
      <button type="button" class="uxbtn" id="uxOled" title="OLED / pure black theme">OLED</button>
      <button type="button" class="uxbtn" id="uxFocus" title="Hide chat for focus">Focus</button>`;
    const donate = $('#donateBtn') || $('#discordBtn');
    if (donate) hdr.insertBefore(wrap, donate);
    else hdr.appendChild(wrap);
  }
  // Bind once (HTML may already contain the buttons from the static shell)
  if (wrap.dataset.bound) {
    const sync = () => {
      const o = $('#uxOled'), f = $('#uxFocus');
      if (o) o.classList.toggle('on', store.get('pdx.oled') === '1');
      if (f) f.classList.toggle('on', store.get('pdx.focus') === '1');
    };
    sync();
    return;
  }
  wrap.dataset.bound = '1';
  if (!$('#uxOled')) {
    wrap.innerHTML = `
      <button type="button" class="uxbtn" id="uxOled" title="OLED / pure black theme">OLED</button>
      <button type="button" class="uxbtn" id="uxFocus" title="Hide chat for focus">Focus</button>`;
  }
  const sync = () => {
    const o = $('#uxOled'), f = $('#uxFocus');
    if (o) o.classList.toggle('on', store.get('pdx.oled') === '1');
    if (f) f.classList.toggle('on', store.get('pdx.focus') === '1');
  };
  const o = $('#uxOled'), f = $('#uxFocus');
  if (o) o.onclick = () => {
    store.set('pdx.oled', store.get('pdx.oled') === '1' ? '0' : '1');
    applyUx(); sync();
  };
  if (f) f.onclick = () => {
    store.set('pdx.focus', store.get('pdx.focus') === '1' ? '0' : '1');
    applyUx(); sync();
  };
  sync();
}
applyUx();
ensureUxToggles(); // instant — slot already in HTML
document.addEventListener('DOMContentLoaded', ensureUxToggles);

/* ---- Profile title / level / team display ---- */
async function enrichProfile() {
  const host = $('#profileHolder');
  if (!host || host.querySelector('.spTitleLine')) return;
  const uid = host.dataset.uid;
  if (!uid) return;
  const sb = window.__pdxSb || window.PDX_SB;
  if (!sb) return;
  let row = {};
  try {
    const { data } = await sb.from('trainer_cards').select('trainer_level,display_title,team,hide_friend_code,hide_online,timezone,languages').eq('user_id', uid).maybeSingle();
    row = data || {};
  } catch {}
  const line = document.createElement('div');
  line.className = 'spTitleLine';
  const bits = [];
  if (row.trainer_level) bits.push(`<span class="spLevel">Lv ${esc(row.trainer_level)}</span>`);
  if (row.display_title) bits.push(`<span class="spTitle">${esc(row.display_title)}</span>`);
  if (row.timezone) bits.push(`<span class="spMeta">🕒 ${esc(row.timezone)}</span>`);
  if (row.languages) bits.push(`<span class="spMeta">💬 ${esc(row.languages)}</span>`);
  if (!bits.length) return;
  line.innerHTML = bits.join('<span class="spDot">·</span>');
  const right = host.querySelector('#rightProfile') || host.querySelector('.leftTopHolder') || host.querySelector('.profileShell');
  if (right) right.appendChild(line);
  // hide friend code if flagged
  if (row.hide_friend_code) {
    host.querySelectorAll('[data-copy], .xcodenum, .friendCode, .spCode').forEach(el => {
      const box = el.closest('.xcodecard, .spPane, .panel') || el;
      if (box && /friend|code/i.test(box.textContent || '')) {
        // soft hide code numbers only
      }
    });
    host.querySelectorAll('.xcodenum').forEach(el => { el.textContent = 'Hidden'; el.style.opacity = '.5'; });
  }
  if (row.hide_online) {
    host.querySelectorAll('.cav.online, .presenceDot').forEach(el => el.classList.remove('online'));
  }
}
const mo = new MutationObserver(() => enrichProfile());
mo.observe(document.documentElement, { childList: true, subtree: true });
setTimeout(enrichProfile, 800);

/* ---- Event presets (Community Day / Spotlight / Raid Hour) ---- */
const PRESETS = [
  { name: 'Community Day', hours: 3, note: 'Featured mon + exclusive move' },
  { name: 'Spotlight Hour', hours: 1, note: 'Hourly spotlight bonuses' },
  { name: 'Raid Hour', hours: 1, note: '5–6pm local raid hour' },
  { name: 'Hatch Day', hours: 3, note: 'Egg event window' },
  { name: 'GO Battle League cup', hours: 168, note: 'Weekly cup rotation' },
];

function injectEventPresets() {
  // Hook when events modal opens - observe for #mEvList parent modal
  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('#mCdOpen')) return;
    setTimeout(() => {
      const m = document.querySelector('.modal, .xmodal, [class*="modal"]');
      // more.js uses its own modal
      const host = document.getElementById('mEvList');
      if (!host || host.parentElement.querySelector('.evPresets')) return;
      const bar = document.createElement('div');
      bar.className = 'evPresets';
      bar.innerHTML = `<div class="muted" style="margin-bottom:6px">Quick add:</div>` +
        PRESETS.map((p, i) => `<button type="button" class="xbtn evPre" data-i="${i}">${esc(p.name)}</button>`).join(' ');
      host.parentElement.insertBefore(bar, host);
      bar.onclick = ev => {
        const b = ev.target.closest('[data-i]');
        if (!b) return;
        const p = PRESETS[+b.dataset.i];
        const name = host.parentElement.querySelector('#mEvName, input[placeholder*="name" i], input[name=name]');
        const hours = host.parentElement.querySelector('#mEvHours, input[type=number]');
        const note = host.parentElement.querySelector('#mEvNote, textarea');
        if (name) name.value = p.name;
        if (hours) hours.value = p.hours;
        if (note) note.value = p.note;
        // try common more.js ids
        const n2 = document.getElementById('mEvName'); if (n2) n2.value = p.name;
        const h2 = document.getElementById('mEvHours'); if (h2) h2.value = p.hours;
        const o2 = document.getElementById('mEvNote'); if (o2) o2.value = p.note;
      };
    }, 200);
  });
}
injectEventPresets();

/* Gen completion rings — fill the reserved #genRings slot in place (no insert = no layout shift) */
function genRings() {
  const box = $('#genRings');
  if (!box || !window.PDX) return;
  const p = window.PDX;
  if (!p.pokemon || !p.pokemon.length) return;
  const GEN_MAX = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
  const stats = GEN_MAX.map((max, i) => {
    const min = i === 0 ? 1 : GEN_MAX[i - 1] + 1;
    let caught = 0, total = max - min + 1;
    for (let id = min; id <= max; id++) {
      const d = p.data[id] || p.data[String(id)];
      if (d && d.caught) caught++;
    }
    return { gen: i + 1, caught, total, pct: Math.round(caught / total * 100) };
  });
  const html = stats.map(s => {
    const r = 18, c = 2 * Math.PI * r;
    const off = c - (s.pct / 100) * c;
    return `<div class="genRing" title="Gen ${s.gen}: ${s.caught}/${s.total}">
      <svg width="48" height="48" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="#1c2736" stroke-width="4"/>
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--cyan)" stroke-width="4"
          stroke-dasharray="${c}" stroke-dashoffset="${off}" stroke-linecap="round"
          transform="rotate(-90 24 24)"/>
        <text x="24" y="26" text-anchor="middle" font-size="11" fill="currentColor" font-weight="700">${s.gen}</text>
      </svg>
      <small>${s.pct}%</small>
    </div>`;
  }).join('');
  if (box.innerHTML !== html) box.innerHTML = html;
}
document.addEventListener('pdx:dex', genRings);
// Try immediately and once PDX is ready (no multi-second delayed inject)
genRings();
const _grWait = setInterval(() => { if (window.PDX && window.PDX.pokemon && window.PDX.pokemon.length) { genRings(); clearInterval(_grWait); } }, 50);
setTimeout(() => clearInterval(_grWait), 8000);
})();
