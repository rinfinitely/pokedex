/* regionals.js — Regional Pokémon map & missing list */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.PDX || null;

/* Common GO regionals (dex id → regions). Not exhaustive of every form; covers the classics players hunt. */
const REGIONALS = [
  { id: 83, name: 'Farfetch’d', regions: ['East Asia'] },
  { id: 115, name: 'Kangaskhan', regions: ['Australia'] },
  { id: 122, name: 'Mr. Mime', regions: ['Europe'] },
  { id: 128, name: 'Tauros', regions: ['North America'] },
  { id: 214, name: 'Heracross', regions: ['Latin America', 'Caribbean'] },
  { id: 222, name: 'Corsola', regions: ['Tropics'] },
  { id: 313, name: 'Volbeat', regions: ['Europe', 'Asia', 'Australia'] },
  { id: 314, name: 'Illumise', regions: ['Americas', 'Africa'] },
  { id: 324, name: 'Torkoal', regions: ['South Asia', 'Southeast Asia', 'Pacific'] },
  { id: 335, name: 'Zangoose', regions: ['Americas', 'Africa'] },
  { id: 336, name: 'Seviper', regions: ['Europe', 'Asia', 'Australia'] },
  { id: 337, name: 'Lunatone', regions: ['Southern Hemisphere'] },
  { id: 338, name: 'Solrock', regions: ['Northern Hemisphere'] },
  { id: 357, name: 'Tropius', regions: ['Africa', 'South Europe', 'Middle East'] },
  { id: 369, name: 'Relicanth', regions: ['New Zealand', 'Pacific'] },
  { id: 417, name: 'Pachirisu', regions: ['Canada', 'Alaska', 'Russia'] },
  { id: 422, name: 'Shellos', regions: ['West / East coasts (form)'] },
  { id: 439, name: 'Mime Jr.', regions: ['Europe'] },
  { id: 455, name: 'Carnivine', regions: ['Southeast US'] },
  { id: 480, name: 'Uxie', regions: ['Asia-Pacific (lakes)'] },
  { id: 481, name: 'Mesprit', regions: ['Europe / Middle East / Africa (lakes)'] },
  { id: 482, name: 'Azelf', regions: ['Americas (lakes)'] },
  { id: 511, name: 'Pansage', regions: ['Asia-Pacific'] },
  { id: 513, name: 'Pansear', regions: ['Europe / Middle East / Africa'] },
  { id: 515, name: 'Panpour', regions: ['Americas'] },
  { id: 538, name: 'Throh', regions: ['North America', 'South America', 'Africa'] },
  { id: 539, name: 'Sawk', regions: ['Europe', 'Asia', 'Australia'] },
  { id: 550, name: 'Basculin', regions: ['Form by region'] },
  { id: 556, name: 'Maractus', regions: ['Southern US', 'Mexico', 'Central America', 'Caribbean'] },
  { id: 561, name: 'Sigilyph', regions: ['Greece', 'Egypt', 'Israel', 'Turkey region'] },
  { id: 626, name: 'Bouffalant', regions: ['New York Metro'] },
  { id: 631, name: 'Heatmor', regions: ['Europe', 'Asia', 'Australia'] },
  { id: 632, name: 'Durant', regions: ['Americas', 'Africa'] },
  { id: 701, name: 'Hawlucha', regions: ['Mexico', 'Central America', 'Chile'] },
  { id: 707, name: 'Klefki', regions: ['France', 'Spain', 'Portugal', 'Greece', 'Italy'] },
  { id: 739, name: 'Crabrawler', regions: ['Pacific islands coasts'] },
  { id: 764, name: 'Comfey', regions: ['Hawaii'] },
  { id: 797, name: 'Celesteela', regions: ['Southern Hemisphere (raid)'] },
  { id: 798, name: 'Kartana', regions: ['Northern Hemisphere (raid)'] },
  { id: 839, name: 'Coalossal', regions: ['UK (via Galarian)'] },
];

const CONTINENTS = [
  'North America', 'South America', 'Europe', 'Africa', 'Asia', 'Oceania', 'Global / Special'
];

function owned(id) {
  const p = P(); if (!p) return false;
  const d = p.data[id] || p.data[String(id)];
  return !!(d && d.caught);
}

function openRegionals() {
  const missing = REGIONALS.filter(r => !owned(r.id));
  const have = REGIONALS.filter(r => owned(r.id));
  const modal = document.createElement('div');
  modal.className = 'cmpModal';
  modal.innerHTML = `<div class="cmpSheet panel regSheet">
    <div class="xhead"><div><b>🌍 Regional Pokémon</b>
      <div class="muted">${have.length}/${REGIONALS.length} owned · ${missing.length} missing</div></div>
      <button type="button" class="xbtn" id="regClose">Close</button></div>
    <div class="regTabs">
      <button type="button" class="qfChip on" data-regtab="missing">Missing (${missing.length})</button>
      <button type="button" class="qfChip" data-regtab="all">All (${REGIONALS.length})</button>
      <button type="button" class="qfChip" data-regtab="owned">Owned (${have.length})</button>
    </div>
    <div class="regList" id="regList"></div>
    <p class="muted regNote">Region notes are approximate community knowledge and can change with events. Always check current event spawns in-game.</p>
  </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener('click', e => { if (e.target === modal || e.target.id === 'regClose') close(); });

  const paint = (tab) => {
    modal.querySelectorAll('[data-regtab]').forEach(b => b.classList.toggle('on', b.dataset.regtab === tab));
    let rows = REGIONALS;
    if (tab === 'missing') rows = missing;
    if (tab === 'owned') rows = have;
    const list = $('#regList', modal);
    list.innerHTML = rows.map(r => {
      const has = owned(r.id);
      return `<div class="regRow ${has ? 'have' : 'need'}">
        <span class="regId">#${String(r.id).padStart(3,'0')}</span>
        <span class="regName">${esc(r.name)}</span>
        <span class="regWhere">${esc(r.regions.join(' · '))}</span>
        <span class="regState">${has ? '✓' : 'Missing'}</span>
      </div>`;
    }).join('') || '<div class="empty small">None in this filter.</div>';
  };
  modal.querySelector('.regTabs').onclick = e => {
    const b = e.target.closest('[data-regtab]'); if (b) paint(b.dataset.regtab);
  };
  paint('missing');
}

function injectRegionalBtn() {
  if ($('#regBtn')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const b = document.createElement('button');
  b.id = 'regBtn'; b.type = 'button'; b.className = 'viewbtn';
  b.textContent = '🌍 Regionals';
  b.title = 'Regional Pokémon checklist';
  b.onclick = openRegionals;
  tools.insertBefore(b, tools.firstChild);
}

document.addEventListener('DOMContentLoaded', injectRegionalBtn);
setTimeout(injectRegionalBtn, 800);
window.PDX_REGIONALS = openRegionals;
})();
