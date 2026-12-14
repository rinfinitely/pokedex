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
  document.body.classList.add('oled'); store.set('pdx.oled', '1'); // OLED is the site base theme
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
    const donate = $('#donateBtn') || $('#discordBtn');
    if (donate) hdr.insertBefore(wrap, donate);
    else hdr.appendChild(wrap);
  }
  // Remove legacy OLED button if present
  const oledBtn = $('#uxOled'); if (oledBtn) oledBtn.remove();
  if (!$('#uxFocus')) {
    const f = document.createElement('button');
    f.type = 'button'; f.className = 'uxbtn'; f.id = 'uxFocus';
    f.title = 'Hide chat for focus'; f.textContent = 'Focus';
    wrap.appendChild(f);
  }
  if (wrap.dataset.bound) {
    const f = $('#uxFocus');
    if (f) f.classList.toggle('on', store.get('pdx.focus') === '1');
    return;
  }
  wrap.dataset.bound = '1';
  const f = $('#uxFocus');
  if (f) {
    f.onclick = () => {
      store.set('pdx.focus', store.get('pdx.focus') === '1' ? '0' : '1');
      applyUx(); f.classList.toggle('on', store.get('pdx.focus') === '1');
    };
    f.classList.toggle('on', store.get('pdx.focus') === '1');
  }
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

})();
